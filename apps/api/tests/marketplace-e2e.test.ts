import { describe, expect, it, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';

const app = createApp();

async function login(email: string, password: string) {
  const res = await request(app).post('/api/v1/auth/login').send({ identifier: email, password });
  expect(res.status).toBe(200);
  return res.body.data.accessToken as string;
}

const cleanupSubIds: string[] = [];
const cleanupOrderIds: string[] = [];
const cleanupPaymentIds: string[] = [];

describe('BANGYA Complete Marketplace & Automation E2E', () => {
  afterAll(async () => {
    if (cleanupOrderIds.length) {
      await prisma.partnerLedgerEntry.deleteMany({ where: { referenceId: { in: cleanupOrderIds } } });
      await prisma.calendarEvent.deleteMany({ where: { mealOrderId: { in: cleanupOrderIds } } });
      await prisma.mealOrder.deleteMany({ where: { id: { in: cleanupOrderIds } } });
    }
    if (cleanupSubIds.length) {
      await prisma.calendarEvent.deleteMany({ where: { subscriptionId: { in: cleanupSubIds } } });
      await prisma.subscription.deleteMany({ where: { id: { in: cleanupSubIds } } });
    }
    if (cleanupPaymentIds.length) {
      await prisma.payment.deleteMany({ where: { id: { in: cleanupPaymentIds } } });
    }
    await prisma.calendarEvent.deleteMany({
      where: { title: { startsWith: 'Prep 20 LUNCH' } },
    });
    await prisma.menuItem.updateMany({
      where: { name: { contains: 'Paneer', mode: 'insensitive' } },
      data: { isAvailable: true },
    });
    await prisma.$disconnect();
  });

  it('enforces RBAC between customer, partner, and admin APIs', async () => {
    const custToken = await login('aarav.mehta@example.com', 'CustomerPass#2026');
    const pRes = await request(app)
      .get('/api/v1/partner/overview')
      .set('Authorization', `Bearer ${custToken}`);
    expect(pRes.status).toBe(403);

    const aRes = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${custToken}`);
    expect(aRes.status).toBe(403);

    const cRes = await request(app)
      .get('/api/v1/customer/overview')
      .set('Authorization', `Bearer ${custToken}`);
    expect(cRes.status).toBe(200);
    expect(cRes.body.data.user.email).toBe('aarav.mehta@example.com');
  });

  it('exposes Razorpay test-mode readiness without leaking secrets', async () => {
    const res = await request(app).get('/api/v1/payments/config');
    expect(res.status).toBe(200);
    expect(res.body.data.gateway).toBe('razorpay');
    expect(res.body.data).not.toHaveProperty('keySecret');
    expect(res.body.data).not.toHaveProperty('webhookSecret');
  });

  it('books a 15-day subscription atomically, syncs calendar, and verifies single-use OTP into immutable ledger', async () => {
    const custToken = await login('aarav.mehta@example.com', 'CustomerPass#2026');
    const partnerToken = await login('sunita.rasoi@bangya.in', 'PartnerPass#2026');

    const kitchen = await prisma.kitchen.findFirst({
      where: { slug: 'sunitas-ghar-rasoi', status: 'APPROVED' },
      include: { mealSlots: { where: { isActive: true }, take: 1 } },
    });
    expect(kitchen).toBeTruthy();
    const slot = kitchen!.mealSlots[0];

    const checkout = await request(app)
      .post('/api/v1/customer/subscriptions/checkout')
      .set('Authorization', `Bearer ${custToken}`)
      .send({
        kitchenId: kitchen!.id,
        slotId: slot.id,
        planType: 'FIFTEEN_DAY',
        confirmTestMode: true,
      });
    expect(checkout.status).toBe(201);
    const { subscription, payment, firstMealOtp } = checkout.body.data;
    expect(firstMealOtp).toMatch(/^\d{6}$/);
    cleanupSubIds.push(subscription.id);
    cleanupPaymentIds.push(payment.id);

    const createdOrders = await prisma.mealOrder.findMany({
      where: { subscriptionId: subscription.id },
      orderBy: { serviceDate: 'asc' },
    });
    expect(createdOrders.length).toBeGreaterThanOrEqual(1);
    createdOrders.forEach((o) => cleanupOrderIds.push(o.id));
    const firstOrder = createdOrders[0];

    // Confirm calendar events were created for both customer and partner
    const calCount = await prisma.calendarEvent.count({ where: { mealOrderId: firstOrder.id } });
    expect(calCount).toBe(2);

    // Partner verifies OTP -> credits immutable ledger
    const verifyOk = await request(app)
      .post(`/api/v1/partner/orders/${firstOrder.id}/verify-pickup`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp: firstMealOtp });
    expect(verifyOk.status).toBe(200);
    expect(verifyOk.body.data.pickupStatus).toBe('PICKED_UP');

    // Replay attack must fail
    const replay = await request(app)
      .post(`/api/v1/partner/orders/${firstOrder.id}/verify-pickup`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ otp: firstMealOtp });
    expect(replay.status).toBe(400);

    // Confirm double-entry immutable ledger rows exist
    const ledger = await prisma.partnerLedgerEntry.findMany({
      where: { referenceId: firstOrder.id },
    });
    expect(ledger.map((l) => l.type).sort()).toEqual(['COMMISSION_DEBIT', 'SALE_CREDIT']);
  });

  it('executes partner cooking schedule & customer reschedule voice AI tools with calendar sync', async () => {
    const partnerToken = await login('sunita.rasoi@bangya.in', 'PartnerPass#2026');
    const custToken = await login('brijesh.customer@example.com', 'CustomerPass#2026');

    const pRes = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ text: 'BANGYA, kal 20 customers ke liye lunch prepare karna hai.', channel: 'VOICE' });
    expect(pRes.status).toBe(200);
    expect(pRes.body.data.actionType).toBe('SET_COOKING_SCHEDULE');

    const cRes = await request(app)
      .post('/api/v1/ai/message')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ text: 'BANGYA, mera kal ka lunch 8 PM par schedule kar do.', channel: 'VOICE' });
    expect(cRes.status).toBe(200);
    expect(cRes.body.data.actionType).toBe('RESCHEDULE_MEAL');
  });

  it('allows super admin to inspect overview and access governance stats', async () => {
    const adminToken = await login('admin@bangya.in', 'BangyaAdmin#2026');
    const res = await request(app)
      .get('/api/v1/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.stats.totalKitchens).toBeGreaterThanOrEqual(1);
    expect(res.body.data.stats.discoveryRadiusMeters).toBe(1000);
  });
});
