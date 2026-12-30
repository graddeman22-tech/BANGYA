import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { env } from '../src/config/env.js';

const app = createApp();
let adminToken = '';
let customerToken = '';
const testWaId = `9197${String(Date.now()).slice(-8)}`;
const createdContactIds: string[] = [];

beforeAll(async () => {
  const adminLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'admin@bangya.in',
    password: 'BangyaAdmin#2026',
  });
  adminToken = adminLogin.body.data.accessToken;

  const custLogin = await request(app).post('/api/v1/auth/login').send({
    identifier: 'aarav.mehta@example.com',
    password: 'CustomerPass#2026',
  });
  customerToken = custLogin.body.data.accessToken;
});

afterAll(async () => {
  await prisma.whatsAppConversation.deleteMany({ where: { waId: testWaId } });
  if (createdContactIds.length > 0) {
    await prisma.contactSubmission.deleteMany({ where: { id: { in: createdContactIds } } });
  }
  await prisma.$disconnect();
});

describe('Public Business Config & Contact Us', () => {
  it('returns centralized founder, contact, office, and WhatsApp click-to-chat without leaking secrets', async () => {
    const res = await request(app).get('/api/v1/public/config');
    expect(res.status).toBe(200);
    expect(res.body.data.founder.name).toBe('Brijesh Bhardwaj');
    expect(res.body.data.founder.designation).toBe('Founder & CEO');
    expect(res.body.data.contact.phoneDisplay).toBe('8953148406');
    expect(res.body.data.office.formatted).toContain('New Ashok Nagar');
    expect(res.body.data.office.formatted).toContain('110096');
    expect(res.body.data.whatsapp.clickToChatUrl).toContain('wa.me/918953148406');

    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('JWT_ACCESS_SECRET');
    expect(serialized).not.toContain('WHATSAPP_ACCESS_TOKEN');
  });

  it('persists a real Contact Us inquiry in PostgreSQL', async () => {
    const res = await request(app).post('/api/v1/public/contact').send({
      fullName: 'QA Visitor',
      email: 'qa.visitor@example.com',
      phone: '+919876543210',
      subject: 'Kitchen inquiry',
      message: 'Testing real PostgreSQL persistence for BANGYA contact inquiries.',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.id).toBeTruthy();
    createdContactIds.push(res.body.data.id);
  });
});

describe('Meta WhatsApp Webhook, RBAC & Grounded AI Flows', () => {
  it('verifies Meta webhook GET handshake and rejects invalid verify token', async () => {
    const bad = await request(app).get(
      '/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345'
    );
    expect(bad.status).toBe(403);

    const ok = await request(app).get(
      `/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(env.WHATSAPP_VERIFY_TOKEN)}&hub.challenge=bangya_ok_99`
    );
    expect(ok.status).toBe(200);
    expect(ok.text).toBe('bangya_ok_99');
  });

  it('blocks non-admin access to WhatsApp admin panel APIs', async () => {
    const anon = await request(app).get('/api/v1/admin/whatsapp/overview');
    expect(anon.status).toBe(401);

    const cust = await request(app)
      .get('/api/v1/admin/whatsapp/overview')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(cust.status).toBe(403);

    const admin = await request(app)
      .get('/api/v1/admin/whatsapp/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(admin.status).toBe(200);
    expect(admin.body.data.metrics.faqCount).toBeGreaterThanOrEqual(5);
  });

  it('processes Hindi/Hinglish 1 KM kitchen discovery, real menu prices, unlinked PII guard, FAQ, complaint escalation, and STOP/START opt-out', async () => {
    // 1. Hinglish nearby kitchen query hits real PostGIS
    const nearbyRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        waId: testWaId,
        profileName: 'Test Diner',
        messageType: 'TEXT',
        text: 'Namaste, mere paas 1 KM mein kaunse kitchen hain?',
      });
    expect(nearbyRes.status).toBe(200);
    expect(nearbyRes.body.data.intent).toBe('NEARBY_KITCHENS');
    expect(nearbyRes.body.data.outboundMsg.body).toContain("Sunita's Ghar Rasoi");
    expect(nearbyRes.body.data.outboundMsg.body).not.toContain("Rekha's HSR Home Table");

    // 2. Menu & real pricing from DB (₹3,150 / ₹1,650)
    const menuRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waId: testWaId, messageType: 'TEXT', text: 'menu aur price batao' });
    expect(menuRes.body.data.intent).toBe('MENU_PRICING');
    expect(menuRes.body.data.outboundMsg.body).toContain('₹');

    // 3. Unlinked user asking for order status must NOT leak personal data
    const orderRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waId: testWaId, messageType: 'TEXT', text: 'where is my order status' });
    expect(orderRes.body.data.intent).toBe('ORDER_STATUS');
    expect(orderRes.body.data.outboundMsg.body.toLowerCase()).toContain('login');

    // 4. Hindi FAQ match
    const faqRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waId: testWaId, messageType: 'TEXT', text: 'क्या डिलीवरी शुल्क लगता है?' });
    expect(faqRes.body.data.outboundMsg.body).toContain('₹0');

    // 5. Complaint triggers HUMAN_HANDOVER escalation
    const complaintRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waId: testWaId, messageType: 'TEXT', text: 'I have a complaint about cold food' });
    expect(complaintRes.body.data.intent).toBe('COMPLAINT');

    const convAfterComplaint = await prisma.whatsAppConversation.findUnique({ where: { waId: testWaId } });
    expect(convAfterComplaint?.mode).toBe('HUMAN_HANDOVER');

    // 6. STOP opts out cleanly
    const stopRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waId: testWaId, messageType: 'TEXT', text: 'STOP' });
    expect(stopRes.body.data.intent).toBe('OPT_OUT');
    const convAfterStop = await prisma.whatsAppConversation.findUnique({ where: { waId: testWaId } });
    expect(convAfterStop?.optedIn).toBe(false);

    // 7. START re-subscribes
    const startRes = await request(app)
      .post('/api/v1/admin/whatsapp/simulate-inbound')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ waId: testWaId, messageType: 'TEXT', text: 'START' });
    expect(startRes.body.data.intent).toBe('OPT_IN');
    const convAfterStart = await prisma.whatsAppConversation.findUnique({ where: { waId: testWaId } });
    expect(convAfterStart?.optedIn).toBe(true);
  });
});
