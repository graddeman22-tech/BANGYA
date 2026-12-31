import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const app = createApp();
let partnerToken = '';
let brijeshToken = '';
let aaravToken = '';
let brijeshId = '';
let partnerId = '';
let createdMemId = '';

beforeAll(async () => {
  const [p, b, a] = await Promise.all([
    request(app).post('/api/v1/auth/login').send({ identifier: 'sunita.rasoi@bangya.in', password: 'PartnerPass#2026' }),
    request(app).post('/api/v1/auth/login').send({ identifier: 'brijesh.customer@example.com', password: 'CustomerPass#2026' }),
    request(app).post('/api/v1/auth/login').send({ identifier: 'aarav.mehta@example.com', password: 'CustomerPass#2026' }),
  ]);
  partnerToken = p.body.data.accessToken;
  partnerId = p.body.data.user.id;
  brijeshToken = b.body.data.accessToken;
  brijeshId = b.body.data.user.id;
  aaravToken = a.body.data.accessToken;

  // Ensure seeded orders align with current UTC today/tomorrow for repeatable test runs
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setUTCDate(today.getUTCDate() + 1);

  await prisma.mealOrder.updateMany({
    where: { orderCode: 'ORD-BNG-BRIJESH-TODAY' },
    data: { serviceDate: today, prepStatus: 'PREPARING', markedReadyAt: null },
  });
  await prisma.mealOrder.updateMany({
    where: { orderCode: 'ORD-BNG-BRIJESH-TMRW' },
    data: { serviceDate: tomorrow, prepStatus: 'SCHEDULED', pausedAt: null },
  });
});

afterAll(async () => {
  if (createdMemId) {
    await prisma.aiMemory.deleteMany({ where: { id: createdMemId } });
  }
  // Reset order back to PREPARING so manual QA can also test the command cleanly
  await prisma.mealOrder.updateMany({
    where: { orderCode: 'ORD-BNG-BRIJESH-TODAY' },
    data: { prepStatus: 'PREPARING', markedReadyAt: null },
  });
  await prisma.mealOrder.updateMany({
    where: { orderCode: 'ORD-BNG-BRIJESH-TMRW' },
    data: { prepStatus: 'SCHEDULED', pausedAt: null },
  });
  await prisma.$disconnect();
});

describe('BANGYA AI — Security, Personal Memory Isolation & Real Actions', () => {
  it('blocks unauthenticated access to all BANGYA AI endpoints', async () => {
    expect((await request(app).get('/api/v1/ai/context')).status).toBe(401);
    expect((await request(app).post('/api/v1/ai/message').send({ text: 'hi' })).status).toBe(401);
    expect((await request(app).get('/api/v1/ai/memories')).status).toBe(401);
  });

  it('enforces strict cross-user isolation for personal AiMemory CRUD', async () => {
    const createRes = await request(app)
      .post('/api/v1/ai/memories')
      .set('Authorization', `Bearer ${brijeshToken}`)
      .send({
        key: 'qa_secret_pref',
        label: 'QA Secret Preference',
        value: 'No onion on Tuesdays',
        category: 'DIET',
      });
    expect(createRes.status).toBe(201);
    createdMemId = createRes.body.data.id;

    // Aarav MUST NOT see, modify, or delete Brijesh's memory
    const aaravList = await request(app)
      .get('/api/v1/ai/memories')
      .set('Authorization', `Bearer ${aaravToken}`);
    expect(aaravList.body.data.some((m: { id: string }) => m.id === createdMemId)).toBe(false);

    const aaravPatch = await request(app)
      .patch(`/api/v1/ai/memories/${createdMemId}`)
      .set('Authorization', `Bearer ${aaravToken}`)
      .send({ value: 'hacked' });
    expect(aaravPatch.status).toBe(404);

    const aaravDel = await request(app)
      .delete(`/api/v1/ai/memories/${createdMemId}`)
      .set('Authorization', `Bearer ${aaravToken}`);
    expect(aaravDel.status).toBe(404);
  });

  it('executes Partner voice command "Brijesh ka khana ready hai" → updates DB → notifies Brijesh → Customer AI confirms READY', async () => {
    // Partner marks Brijesh's order ready via natural Hinglish voice command
    const partnerRes = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ text: 'BANGYA, Brijesh ka khana ready hai.', channel: 'VOICE' });

    expect(partnerRes.status).toBe(200);
    expect(partnerRes.body.data.intent).toBe('MARK_ORDER_READY');
    expect(partnerRes.body.data.actionStatus).toBe('EXECUTED');
    expect(partnerRes.body.data.avatarState).toBe('SUCCESS');

    // Verify real PostgreSQL order row mutated
    const order = await prisma.mealOrder.findUnique({ where: { orderCode: 'ORD-BNG-BRIJESH-TODAY' } });
    expect(order?.prepStatus).toBe('READY_FOR_PICKUP');

    // Verify real Notification created for Brijesh
    const notif = await prisma.notification.findFirst({
      where: { userId: brijeshId, type: 'MEAL_READY' },
      orderBy: { createdAt: 'desc' },
    });
    expect(notif?.body).toContain('Aapka khana ready ho gaya hai');

    // Customer checks order status naturally and sees real READY status
    const custRes = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${brijeshToken}`)
      .send({ text: 'BANGYA, mera khana ready hua kya?', channel: 'VOICE' });
    expect(custRes.body.data.avatarState).toBe('SUCCESS');
    expect(custRes.body.data.reply.toUpperCase()).toContain('READY');
  });

  it('returns tomorrow cooking schedule for Partner and delivers late arrival notification from Customer', async () => {
    const schedRes = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ text: 'BANGYA, kal ka cooking schedule batao.', channel: 'VOICE' });
    expect(schedRes.status).toBe(200);
    expect(schedRes.body.data.intent).toBe('COOKING_SCHEDULE');
    expect(schedRes.body.data.reply).toContain('Brijesh');

    const lateRes = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${brijeshToken}`)
      .send({ text: 'BANGYA, kitchen partner ko bata do main 15 minute late hoon.', channel: 'VOICE' });
    expect(lateRes.status).toBe(200);
    expect(lateRes.body.data.intent).toBe('NOTIFY_KITCHEN_LATE');
    expect(lateRes.body.data.avatarState).toBe('SUCCESS');

    const partnerNotif = await prisma.notification.findFirst({
      where: { userId: partnerId, type: 'CUSTOMER_LATE_ARRIVAL' },
      orderBy: { createdAt: 'desc' },
    });
    expect(partnerNotif?.title).toContain('15 min late');
  });

  it('requires explicit confirmation before pausing a meal and rejects cross-user confirmation', async () => {
    const pauseReq = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${brijeshToken}`)
      .send({ text: 'Please pause tomorrow meal', channel: 'TEXT' });
    expect(pauseReq.body.data.actionStatus).toBe('PENDING_CONFIRMATION');
    const actionId = pauseReq.body.data.pendingAction.id as string;

    // Order must NOT be mutated yet
    const before = await prisma.mealOrder.findUnique({ where: { orderCode: 'ORD-BNG-BRIJESH-TMRW' } });
    expect(before?.prepStatus).toBe('SCHEDULED');

    // Another customer CANNOT confirm Brijesh's pending action
    const spoof = await request(app)
      .post(`/api/v1/ai/actions/${actionId}/confirm`)
      .set('Authorization', `Bearer ${aaravToken}`)
      .send({ decision: 'CONFIRM' });
    expect(spoof.status).toBe(404);

    // Owner cancels cleanly
    const cancel = await request(app)
      .post(`/api/v1/ai/actions/${actionId}/confirm`)
      .set('Authorization', `Bearer ${brijeshToken}`)
      .send({ decision: 'CANCEL' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.status).toBe('CANCELLED');
  });
});
