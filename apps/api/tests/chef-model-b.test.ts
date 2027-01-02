import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { BANGYA_CONSTANTS } from '@bangya/shared';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const app = createApp();

describe('Model B — Chef-at-Home Bookings, RBAC, OTP/QR & Delivery Flag', () => {
  let customerToken = '';
  let partnerToken = '';
  let adminToken = '';
  let chefProfileId = '';
  let kitchenId = '';
  let ruleId = '';
  let createdBookingId = '';
  let createdPaymentId = '';
  let createdOtp = '';
  let testDate = '';

  beforeAll(async () => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 9);
    testDate = d.toISOString().slice(0, 10);

    const [custRes, partRes, admRes] = await Promise.all([
      request(app).post('/api/v1/auth/login').send({
        identifier: 'aarav.mehta@example.com',
        password: 'CustomerPass#2026',
      }),
      request(app).post('/api/v1/auth/login').send({
        identifier: 'sunita.rasoi@bangya.in',
        password: 'PartnerPass#2026',
      }),
      request(app).post('/api/v1/auth/login').send({
        identifier: 'admin@bangya.in',
        password: 'BangyaAdmin#2026',
      }),
    ]);

    customerToken = custRes.body.data.accessToken;
    partnerToken = partRes.body.data.accessToken;
    adminToken = admRes.body.data.accessToken;

    const sunitaUser = await prisma.user.findUnique({ where: { email: 'sunita.rasoi@bangya.in' } });
    const chef = await prisma.chefProfile.findUnique({ where: { userId: sunitaUser!.id } });
    const kitchen = await prisma.kitchen.findUnique({ where: { slug: 'sunitas-ghar-rasoi' } });
    const rule = await prisma.dishPricingRule.findFirst({ where: { kitchenId: kitchen!.id, isActive: true } });

    chefProfileId = chef!.id;
    kitchenId = kitchen!.id;
    ruleId = rule!.id;
  });

  afterAll(async () => {
    if (createdBookingId) {
      await prisma.calendarEvent.deleteMany({
        where: { metaJson: { path: ['chefBookingId'], equals: createdBookingId } },
      });
      await prisma.chefPickupToken.deleteMany({ where: { chefBookingId: createdBookingId } });
      await prisma.chefBooking.deleteMany({ where: { id: createdBookingId } });
    }
    if (createdPaymentId) {
      await prisma.payment.deleteMany({ where: { id: createdPaymentId } });
    }
    await prisma.$disconnect();
  });

  it('exposes public chef directory with pricing rules (no auth required)', async () => {
    const res = await request(app).get('/api/v1/chef/directory');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.chefs)).toBe(true);
    const sunita = res.body.data.chefs.find((c: { id: string }) => c.id === chefProfileId);
    expect(sunita).toBeDefined();
    expect(sunita.pricingRules.length).toBeGreaterThan(0);
    expect(res.body.data.deliveryEnabled).toBe(false);
  });

  it('ignores commissionBps tampering in partner chef profile PATCH', async () => {
    const before = await prisma.chefProfile.findUnique({ where: { id: chefProfileId } });
    const res = await request(app)
      .patch('/api/v1/chef/profile')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ bio: before?.bio ?? 'Updated bio', commissionBps: 0 });
    expect(res.status).toBe(200);
    const after = await prisma.chefProfile.findUnique({ where: { id: chefProfileId } });
    expect(after?.commissionBps).toBe(before?.commissionBps ?? null);
  });

  it('blocks delivery bookings when delivery_enabled feature flag is false', async () => {
    const res = await request(app)
      .post('/api/v1/chef/bookings/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        chefProfileId,
        kitchenId,
        dishPricingRuleId: ruleId,
        serviceDate: testDate,
        startTime: '17:00',
        endTime: '20:00',
        headcount: 4,
        durationHours: 3,
        addressLine: '14th Main Rd, Koramangala',
        lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
        lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
        isDelivery: true,
        confirmTestMode: true,
      });
    expect(res.status).toBe(403);
  });

  it('rejects self-pickup chef bookings outside the strict 1 KM PostGIS radius', async () => {
    const res = await request(app)
      .post('/api/v1/chef/bookings/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        chefProfileId,
        kitchenId,
        dishPricingRuleId: ruleId,
        serviceDate: testDate,
        startTime: '17:00',
        endTime: '20:00',
        headcount: 4,
        durationHours: 3,
        addressLine: 'Far Location, Bengaluru',
        lat: 12.9716,
        lng: 77.5946,
        isDelivery: false,
        confirmTestMode: true,
      });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/1000m/i);
  });

  it('creates an atomic chef booking with dedicated ChefPickupToken, calendar sync & OTP', async () => {
    const res = await request(app)
      .post('/api/v1/chef/bookings/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        chefProfileId,
        kitchenId,
        dishPricingRuleId: ruleId,
        serviceDate: testDate,
        startTime: '17:00',
        endTime: '20:00',
        headcount: 4,
        durationHours: 3,
        addressLine: '14th Main Road, Koramangala 4th Block',
        lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
        lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
        isDelivery: false,
        confirmTestMode: true,
        idempotencyKey: `vitest-chef-${Date.now()}`,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.testMode).toBe(true);
    expect(res.body.data.chefBooking.status).toBe('CONFIRMED');
    expect(res.body.data.pickupOtp).toMatch(/^\d{6}$/);

    createdBookingId = res.body.data.chefBooking.id;
    createdPaymentId = res.body.data.payment.id;
    createdOtp = res.body.data.pickupOtp;
  });

  it('prevents overlapping bookings for the same chef', async () => {
    const res = await request(app)
      .post('/api/v1/chef/bookings/checkout')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        chefProfileId,
        kitchenId,
        dishPricingRuleId: ruleId,
        serviceDate: testDate,
        startTime: '18:00',
        endTime: '21:00',
        headcount: 4,
        durationHours: 3,
        addressLine: '14th Main Road, Koramangala 4th Block',
        lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
        lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
        isDelivery: false,
        confirmTestMode: true,
      });
    expect(res.status).toBe(409);
  });

  it('enforces RBAC: customer cannot mark COMPLETED or self-verify OTP', async () => {
    const statusRes = await request(app)
      .patch(`/api/v1/chef/bookings/${createdBookingId}/status`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ status: 'COMPLETED' });
    expect(statusRes.status).toBe(403);

    const otpRes = await request(app)
      .post(`/api/v1/chef/bookings/${createdBookingId}/verify-pickup`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ otp: createdOtp });
    expect(otpRes.status).toBe(403);
  });

  it('allows assigned chef to see booking, mark READY_FOR_PICKUP, verify OTP once & block replay', async () => {
    const listRes = await request(app)
      .get('/api/v1/chef/bookings')
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.some((b: { id: string }) => b.id === createdBookingId)).toBe(true);

    const readyRes = await request(app)
      .patch(`/api/v1/chef/bookings/${createdBookingId}/status`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ status: 'READY_FOR_PICKUP' });
    expect(readyRes.status).toBe(200);
    expect(readyRes.body.data.status).toBe('READY_FOR_PICKUP');

    const badOtp = await request(app)
      .post(`/api/v1/chef/bookings/${createdBookingId}/verify-pickup`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp: createdOtp === '000000' ? '111111' : '000000' });
    expect(badOtp.status).toBe(400);

    const verifyRes = await request(app)
      .post(`/api/v1/chef/bookings/${createdBookingId}/verify-pickup`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp: createdOtp });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.status).toBe('COMPLETED');

    const replayRes = await request(app)
      .post(`/api/v1/chef/bookings/${createdBookingId}/verify-pickup`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ otp: createdOtp });
    expect(replayRes.status).toBe(400);
  });
});
