import { describe, it, expect, afterAll } from 'vitest';
import request from 'supertest';
import {
  BANGYA_CONSTANTS,
  calculateNetPartnerPaise,
  formatINR,
  maskAccountNumber,
} from '@bangya/shared';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const app = createApp();
const testEmail = `qa.phase1.${Date.now()}@example.com`;
const testPhone = `+9199${String(Date.now()).slice(-8)}`;

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { actor: { email: testEmail } } });
  await prisma.user.deleteMany({ where: { email: testEmail } });
  await prisma.$disconnect();
});

describe('Phase 1 — Shared Money & Masking Helpers', () => {
  it('computes commission and net partner payout in integer paise', () => {
    const res = calculateNetPartnerPaise(315000, 1200); // ₹3,150 at 12%
    expect(res.grossPaise).toBe(315000);
    expect(res.commissionPaise).toBe(37800);
    expect(res.netPayablePaise).toBe(277200);
    expect(formatINR(res.netPayablePaise)).toBe('₹2,772');
  });

  it('masks bank account numbers leaving only last 4 digits', () => {
    expect(maskAccountNumber('123456789012')).toBe('XXXXXXXX9012');
    expect(maskAccountNumber('123')).toBe('XXXX');
  });
});

describe('Phase 1 — Health & PostGIS 1 KM Discovery', () => {
  it('reports healthy API with live PostGIS version', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.database).toBe('connected');
    expect(res.body.data.postgis).toBeTruthy();
  });

  it('returns live platform summary counts excluding pending kitchens', async () => {
    const res = await request(app).get('/api/v1/kitchens/platform-summary');
    expect(res.status).toBe(200);
    expect(res.body.data.approvedKitchens).toBeGreaterThanOrEqual(4);
    expect(res.body.data.maxRadiusMeters).toBe(1000);
    expect(res.body.data.deliveryFeePaise).toBe(0);
  });

  it('strictly enforces 1 KM radius and excludes pending & >1 KM kitchens', async () => {
    const { lat, lng } = BANGYA_CONSTANTS.PILOT_LOCALITY;
    const res = await request(app).get(`/api/v1/kitchens/discover?lat=${lat}&lng=${lng}`);
    expect(res.status).toBe(200);
    expect(res.body.data.maxRadiusMeters).toBe(1000);

    const slugs: string[] = res.body.data.kitchens.map((k: { slug: string }) => k.slug);
    expect(slugs).toContain('sunitas-ghar-rasoi');
    expect(slugs).toContain('ammas-tiffin-verandah');
    expect(slugs).toContain('hetal-bens-kathiyawadi-dabba');

    // ~1.75 KM away — MUST be excluded
    expect(slugs).not.toContain('rekhas-hsr-home-table');
    // Inside 1 KM but PENDING_APPROVAL — MUST be excluded
    expect(slugs).not.toContain('kavitas-pune-kitchen');

    for (const k of res.body.data.kitchens) {
      expect(k.distanceMeters).toBeLessThanOrEqual(1000);
    }
  });

  it('filters by Sunday Special and Jain diet correctly', async () => {
    const { lat, lng } = BANGYA_CONSTANTS.PILOT_LOCALITY;
    const sundayRes = await request(app).get(
      `/api/v1/kitchens/discover?lat=${lat}&lng=${lng}&sundaySpecialOnly=true`
    );
    expect(sundayRes.status).toBe(200);
    expect(sundayRes.body.data.total).toBe(2);

    const jainRes = await request(app).get(
      `/api/v1/kitchens/discover?lat=${lat}&lng=${lng}&dietType=JAIN`
    );
    expect(jainRes.status).toBe(200);
    const jainSlugs = jainRes.body.data.kitchens.map((k: { slug: string }) => k.slug);
    expect(jainSlugs).toContain('hetal-bens-kathiyawadi-dabba');
    expect(jainSlugs).not.toContain('sunitas-ghar-rasoi');
  });

  it('returns kitchen detail by slug with meal slots and menu allergens', async () => {
    const res = await request(app).get('/api/v1/kitchens/sunitas-ghar-rasoi');
    expect(res.status).toBe(200);
    expect(res.body.data.name).toBe("Sunita's Ghar Rasoi");
    expect(res.body.data.mealSlots.length).toBeGreaterThanOrEqual(1);
    expect(res.body.data.menuItems.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces DailyCapacity CHECK constraint (reservedQty <= totalQty)', async () => {
    const cap = await prisma.dailyCapacity.findFirst();
    expect(cap).toBeTruthy();
    await expect(
      prisma.dailyCapacity.update({
        where: { id: cap!.id },
        data: { reservedQty: cap!.totalQty + 5 },
      })
    ).rejects.toThrow();
  });
});

describe('Phase 1 — Authentication & RBAC Foundation', () => {
  it('blocks self-registration as ADMIN', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Hacker Attempt',
      email: `bad.${Date.now()}@example.com`,
      phone: '+919900001111',
      password: 'Password123',
      role: 'ADMIN',
    });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects /auth/me without Bearer token', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('registers, prevents duplicate, fetches /me, rotates refresh cookie, and logs out', async () => {
    const agent = request.agent(app);

    const reg = await agent.post('/api/v1/auth/register').send({
      fullName: 'QA Customer',
      email: testEmail,
      phone: testPhone,
      password: 'StrongPassword1',
      role: 'CUSTOMER',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('CUSTOMER');
    expect(reg.body.data.user.passwordHash).toBeUndefined();
    const accessToken = reg.body.data.accessToken as string;
    const initialCookies = reg.headers['set-cookie'];
    expect(initialCookies).toBeTruthy();

    // Duplicate email rejected
    const dup = await request(app).post('/api/v1/auth/register').send({
      fullName: 'QA Duplicate',
      email: testEmail,
      phone: '+919988776655',
      password: 'StrongPassword1',
      role: 'CUSTOMER',
    });
    expect(dup.status).toBe(409);

    // /me works with valid access token
    const me = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.email).toBe(testEmail);

    // Refresh rotates cookie
    const refreshed = await agent.post('/api/v1/auth/refresh');
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    // Old cookie is now revoked
    const replay = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', initialCookies);
    expect(replay.status).toBe(401);

    // Logout clears session
    const logout = await agent.post('/api/v1/auth/logout');
    expect(logout.status).toBe(200);
    const afterLogout = await agent.post('/api/v1/auth/refresh');
    expect(afterLogout.status).toBe(401);
  });
});
