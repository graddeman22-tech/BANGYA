import { Router } from 'express';
import { z } from 'zod';
import { BANGYA_CONSTANTS, calculateCommissionPaise } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { requireAuth, requireRole, assertKitchenOwnership } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { Errors } from '../../utils/errors.js';
import { generateNumericOtp, generateOpaqueToken, sha256, timingSafeEqualHex } from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';
import { generateCode, startOfUtcDay } from '../../utils/calendarSync.js';
import { syncOrderCalendarEvents } from '../../utils/calendarSync.js';
import { sendTransactionalWhatsAppNotification } from '../whatsapp/whatsapp.service.js';
import { formatINR } from '@bangya/shared';

export const chefRouter = Router();

// Chef routes: customers + partners + admins can read; only customers can book.
chefRouter.use(requireAuth);

/**
 * Feature flag: Local Delivery is OFF by default.
 * When delivery_enabled platform setting is false, all delivery operations return 403.
 */
async function assertDeliveryEnabled() {
  const setting = await prisma.platformSetting.findUnique({ where: { key: 'delivery_enabled' } });
  const enabled = setting?.valueJson === true;
  if (!enabled) {
    throw Errors.forbidden('Local delivery is not enabled. Self-pickup is the only fulfilment mode.');
  }
}

const chefProfileSchema = z.object({
  userId: z.string().uuid().optional(),
  specialty: z.string().min(2).max(120).optional(),
  yearsExperience: z.number().int().min(0).max(60).optional(),
  serviceRadiusKm: z.number().int().min(1).max(50).optional().default(5),
  isAvailableForBooking: z.boolean().optional().default(true),
  bio: z.string().max(1000).optional(),
  hourlyRatePaise: z.number().int().min(0).optional(),
  commissionBps: z.number().int().min(0).max(10000).optional(),
});

const dishPricingRuleSchema = z.object({
  kitchenId: z.string().uuid(),
  slotId: z.string().uuid().optional().nullable(),
  dishName: z.string().min(2).max(120),
  basePricePaise: z.number().int().min(0).max(1_000_000),
  perHeadPricePaise: z.number().int().min(0).max(1_000_000).optional().nullable(),
  minHeadcount: z.number().int().min(1).max(50).default(1),
  maxHeadcount: z.number().int().min(1).max(50).default(10),
  durationHours: z.number().int().min(1).max(24).optional(),
  isActive: z.boolean().default(true),
});

const chefBookingCheckoutSchema = z.object({
  chefProfileId: z.string().uuid(),
  kitchenId: z.string().uuid().optional().nullable(),
  dishPricingRuleId: z.string().uuid().optional().nullable(),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  headcount: z.number().int().min(1).max(50),
  durationHours: z.number().int().min(1).max(24),
  addressLine: z.string().min(5).max(300),
  landmark: z.string().max(120).optional().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDelivery: z.boolean().optional().default(false),
  notes: z.string().max(500).optional().nullable(),
  idempotencyKey: z.string().min(6).max(100).optional(),
  confirmTestMode: z.boolean().optional().default(true),
});

// ─── Chef Profile CRUD (partner owns their chef profile) ─────────────────────

chefRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const profile = await prisma.chefProfile.findUnique({
      where: { userId: req.user!.id },
      include: { bookings: { orderBy: { serviceDate: 'asc' }, take: 30 } },
    });
    res.json({ success: true, data: profile });
  })
);

chefRouter.post(
  '/profile',
  validateBody(chefProfileSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.chefProfile.findUnique({ where: { userId: req.user!.id } });
    if (existing) throw Errors.conflict('Chef profile already exists for this user');
    const profile = await prisma.chefProfile.create({
      data: { ...req.body, userId: req.user!.id },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CHEF_PROFILE_CREATED',
      entityType: 'ChefProfile',
      entityId: profile.id,
    });
    res.status(201).json({ success: true, data: profile });
  })
);

chefRouter.patch(
  '/profile',
  validateBody(chefProfileSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.chefProfile.findUnique({ where: { userId: req.user!.id } });
    if (!existing) throw Errors.notFound('Chef profile not found');
    const updated = await prisma.chefProfile.update({
      where: { id: existing.id },
      data: req.body,
    });
    res.json({ success: true, data: updated });
  })
);

// ─── Dish Pricing Rules (Model B dynamic pricing) ────────────────────────────

chefRouter.post(
  '/pricing-rules',
  validateBody(dishPricingRuleSchema),
  asyncHandler(async (req, res) => {
    // Only partners/admins can create pricing rules for their own kitchen
    const kitchen = await prisma.kitchen.findUnique({
      where: { id: req.body.kitchenId },
      select: { partnerProfile: { select: { userId: true } } },
    });
    if (!kitchen) throw Errors.notFound('Kitchen not found');
    if (req.user!.role !== 'ADMIN' && kitchen.partnerProfile.userId !== req.user!.id) {
      throw Errors.forbidden('Cannot create pricing rules for another partner kitchen');
    }

    const rule = await prisma.dishPricingRule.create({
      data: req.body,
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'DISH_PRICING_RULE_CREATED',
      entityType: 'DishPricingRule',
      entityId: rule.id,
    });
    res.status(201).json({ success: true, data: rule });
  })
);

chefRouter.get(
  '/pricing-rules/:kitchenId',
  asyncHandler(async (req, res) => {
    const rules = await prisma.dishPricingRule.findMany({
      where: { kitchenId: String(req.params.kitchenId), isActive: true },
      include: { slot: { select: { id: true, label: true, type: true, pickupWindowStart: true, pickupWindowEnd: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: rules });
  })
);

// ─── Atomic Chef-at-Home Booking Checkout ────────────────────────────────────

chefRouter.post(
  '/bookings/checkout',
  validateBody(chefBookingCheckoutSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const {
      chefProfileId,
      kitchenId,
      dishPricingRuleId,
      serviceDate,
      startTime,
      endTime,
      headcount,
      durationHours,
      addressLine,
      landmark,
      lat,
      lng,
      isDelivery = false,
      notes,
      idempotencyKey,
      confirmTestMode = true,
    } = req.body;

    // Delivery must be explicitly enabled via feature flag
    if (isDelivery) {
      await assertDeliveryEnabled();
    }

    const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
    if (env.RAZORPAY_MODE === 'live' && !razorpayConfigured) {
      throw Errors.badRequest(
        'Live Razorpay keys are not configured. Switch to test mode or configure credentials.'
      );
    }

    // Validate chef profile exists and is available
    const chefProfile = await prisma.chefProfile.findUnique({
      where: { id: chefProfileId },
      select: { id: true, userId: true, isAvailableForBooking: true, commissionBps: true, hourlyRatePaise: true },
    });
    if (!chefProfile || !chefProfile.isAvailableForBooking) {
      throw Errors.notFound('Chef not available for booking');
    }

    // Validate pricing rule and compute amount in integer paise
    let basePricePaise = chefProfile.hourlyRatePaise ?? 0;
    let perHeadPricePaise: number | null = null;
    let effectiveDurationHours = durationHours;
    let rule: { id: string; basePricePaise: number; perHeadPricePaise: number | null; minHeadcount: number; maxHeadcount: number; isActive: boolean; durationHours: number | null; kitchenId: string } | null = null;

    if (dishPricingRuleId) {
      rule = await prisma.dishPricingRule.findUnique({
        where: { id: dishPricingRuleId },
        select: { id: true, basePricePaise: true, perHeadPricePaise: true, minHeadcount: true, maxHeadcount: true, isActive: true, durationHours: true, kitchenId: true },
      });
      if (!rule || !rule.isActive) throw Errors.notFound('Pricing rule not found or inactive');
      if (headcount < rule.minHeadcount || headcount > rule.maxHeadcount) {
        throw Errors.badRequest(`Headcount must be between ${rule.minHeadcount} and ${rule.maxHeadcount}`);
      }
      basePricePaise = rule.basePricePaise;
      perHeadPricePaise = rule.perHeadPricePaise ?? null;
      // If pricing rule has durationHours, prefer it unless explicitly overridden
      if (!durationHours && rule.durationHours) effectiveDurationHours = rule.durationHours;
    }

    if (durationHours && rule?.durationHours && durationHours !== rule.durationHours) {
      effectiveDurationHours = durationHours;
    }

    const perHeadTotalPaise = perHeadPricePaise ? perHeadPricePaise * headcount : 0;
    const subtotalPaise = basePricePaise + perHeadTotalPaise;
    const taxPaise = 0; // Tax can be configured via platform settings; kept explicit at 0 for MVP
    const commissionBps =
      chefProfile.commissionBps ?? BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS;
    const commissionPaise = calculateCommissionPaise(subtotalPaise, commissionBps);
    const totalPaise = subtotalPaise;
    const netPayablePaise = totalPaise - commissionPaise;

    // Enforce 1 KM radius for self-pickup chef bookings when coordinates supplied
    // Delivery bookings use DeliveryZone radius instead (OFF-by-default flag above)
    if (!isDelivery && lat !== undefined && lng !== undefined && kitchenId) {
      const [{ dist_m }] = await prisma.$queryRaw<Array<{ dist_m: number }>>`
        SELECT ST_Distance(
          location,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        )::int AS dist_m
        FROM "Kitchen"
        WHERE id = ${kitchenId}
      `;
      const distanceMeters = dist_m ?? 0;
      if (distanceMeters > BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS) {
        throw Errors.badRequest(
          `This kitchen is ${distanceMeters}m away. Self-pickup bookings are limited to ${BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS}m.`
        );
      }
    }

    const idemKey = idempotencyKey ?? `chef-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey: idemKey },
      include: { chefBooking: true },
    });
    if (existingPayment?.chefBooking) {
      res.json({ success: true, data: { chefBooking: existingPayment.chefBooking, payment: existingPayment, duplicate: true } });
      return;
    }

    const simulatedCapture = !razorpayConfigured && confirmTestMode;
    const paymentStatus = simulatedCapture ? 'CAPTURED' : 'CREATED';
    const bookingStatus = simulatedCapture ? 'CONFIRMED' : 'PENDING_PAYMENT';

    // Generate single-use 6-digit pickup OTP (hashed at rest)
    const pickupOtp = generateNumericOtp(6);
    const pickupOtpHash = sha256(`${userId}:${pickupOtp}`);
    const pickupExpiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

    const result = await prisma.$transaction(async (tx) => {
      // Atomic capacity-style lock: ensure chef has no overlapping confirmed booking
      const overlapping = await tx.chefBooking.findFirst({
        where: {
          chefProfileId,
          serviceDate: new Date(`${serviceDate}T00:00:00.000Z`),
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
          OR: [
            { startTime: { lt: endTime }, endTime: { gt: startTime } },
          ],
        },
      });
      if (overlapping) {
        throw Errors.badRequest('Chef already has a confirmed booking overlapping this time slot');
      }

      const payment = await tx.payment.create({
        data: {
          reference: generateCode('PAY'),
          idempotencyKey: idemKey,
          customerId: userId,
          gateway: razorpayConfigured ? 'razorpay' : 'razorpay_test_sim',
          amountPaise: totalPaise,
          status: paymentStatus,
          verifiedAt: simulatedCapture ? new Date() : null,
          metadataJson: {
            bookingType: 'CHEF_AT_HOME',
            chefProfileId,
            dishPricingRuleId,
            headcount,
            durationHours: effectiveDurationHours,
            testMode: !razorpayConfigured,
          },
        },
      });

      const bookingCode = generateCode('CHEF');
      const booking = await tx.chefBooking.create({
        data: {
          bookingCode,
          customerId: userId,
          chefProfileId,
          kitchenId: kitchenId ?? null,
          dishPricingRuleId: dishPricingRuleId ?? null,
          serviceDate: new Date(`${serviceDate}T00:00:00.000Z`),
          startTime,
          endTime,
          headcount,
          durationHours: effectiveDurationHours,
          basePricePaise,
          perHeadPricePaise: perHeadPricePaise ?? null,
          subtotalPaise,
          taxPaise,
          totalPaise,
          commissionBps,
          commissionPaise,
          netPayablePaise,
          status: bookingStatus,
          paymentId: payment.id,
          notes: notes ?? null,
          addressLine,
          landmark: landmark ?? null,
          lat,
          lng,
          isDelivery,
        },
      });

      // Create single-use pickup token for the booking
      await tx.pickupToken.create({
        data: {
          mealOrderId: booking.id,
          otpHash: pickupOtpHash,
          qrTokenHash: generateOpaqueToken(32),
          expiresAt: pickupExpiresAt,
          usedAt: null,
          attempts: 0,
          maxAttempts: 5,
        },
      });

      return { booking, payment, pickupOtp: simulatedCapture ? pickupOtp : null };
    });

    await recordAuditLog({
      actorId: userId,
      actorRole: req.user!.role,
      action: 'CHEF_BOOKING_CHECKOUT',
      entityType: 'ChefBooking',
      entityId: result.booking.id,
      meta: { totalPaise, commissionPaise, netPayablePaise, isDelivery },
    });

    res.status(201).json({
      success: true,
      data: {
        chefBooking: result.booking,
        payment: result.payment,
        pickupOtp: result.pickupOtp, // null in live mode until webhook confirms
        totalFormatted: formatINR(totalPaise),
        commissionFormatted: formatINR(commissionPaise),
        netPayableFormatted: formatINR(netPayablePaise),
      },
    });
  })
);

// ─── Chef Booking Management ─────────────────────────────────────────────────

chefRouter.get(
  '/bookings',
  asyncHandler(async (req, res) => {
    const where: Record<string, unknown> = {};
    if (req.user!.role !== 'ADMIN' && req.user!.role !== 'SUPER_ADMIN') {
      where.customerId = req.user!.id;
    }
    const bookings = await prisma.chefBooking.findMany({
      where,
      include: {
        chefProfile: true,
        kitchen: { select: { id: true, name: true, slug: true, locality: true } },
        payment: { select: { id: true, status: true, amountPaise: true, verifiedAt: true } },
      },
      orderBy: { serviceDate: 'asc' },
      take: 50,
    });
    const bookingIds = bookings.map((b) => b.id);
    const pickupTokens = bookingIds.length
      ? await prisma.pickupToken.findMany({ where: { mealOrderId: { in: bookingIds } }, select: { mealOrderId: true, id: true, expiresAt: true, usedAt: true } })
      : [];
    const tokenByBooking = new Map(pickupTokens.map((t) => [t.mealOrderId, t]));
    const data = bookings.map((b) => ({ ...b, pickupToken: tokenByBooking.get(b.id) ?? null }));
    res.json({ success: true, data });
  })
);

chefRouter.patch(
  '/bookings/:id/status',
  asyncHandler(async (req, res) => {
    const booking = await prisma.chefBooking.findUnique({
      where: { id: String(req.params.id) },
      include: { chefProfile: true },
    });
    if (!booking) throw Errors.notFound('Booking not found');
    if (req.user!.role !== 'ADMIN' && req.user!.role !== 'SUPER_ADMIN' && booking.customerId !== req.user!.id) {
      throw Errors.forbidden('Not authorized to update this booking');
    }

    const status = z.enum(['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'COMPLETED', 'CANCELLED', 'REFUNDED']).parse(req.body);
    const updated = await prisma.chefBooking.update({
      where: { id: booking.id },
      data: { status },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CHEF_BOOKING_STATUS_UPDATED',
      entityType: 'ChefBooking',
      entityId: booking.id,
      meta: { status },
    });
    res.json({ success: true, data: updated });
  })
);

// ─── Single-Use Pickup Token Verification (OTP/QR) for Chef Bookings ─────────

chefRouter.post(
  '/bookings/:id/verify-pickup',
  asyncHandler(async (req, res) => {
    const booking = await prisma.chefBooking.findUnique({
      where: { id: String(req.params.id) },
      include: { customer: { select: { id: true, fullName: true } }, chefProfile: true },
    });
    if (!booking) throw Errors.notFound('Booking not found');
    if (req.user!.role !== 'ADMIN' && req.user!.role !== 'SUPER_ADMIN' && booking.customerId !== req.user!.id) {
      throw Errors.forbidden('Not authorized to verify this pickup');
    }

    const pickupToken = await prisma.pickupToken.findUnique({
      where: { mealOrderId: booking.id },
    });
    if (!pickupToken) throw Errors.badRequest('No pickup token generated for this booking');
    if (pickupToken.usedAt) throw Errors.badRequest('Pickup token already consumed');
    if (pickupToken.attempts >= pickupToken.maxAttempts) {
      throw Errors.badRequest('Maximum OTP attempts reached. Contact support.');
    }
    if (new Date() > pickupToken.expiresAt) {
      throw Errors.badRequest('Pickup token has expired');
    }

    const { otp } = z.object({ otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit pickup OTP') }).parse(req.body);
    const providedHash = sha256(`${booking.customerId}:${otp}`);
    if (!timingSafeEqualHex(pickupToken.otpHash, providedHash)) {
      await prisma.pickupToken.update({
        where: { id: pickupToken.id },
        data: { attempts: { increment: 1 } },
      });
      throw Errors.badRequest('Invalid pickup OTP');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.pickupToken.update({
        where: { id: pickupToken.id },
        data: { usedAt: new Date(), attempts: { increment: 1 } },
      });
      return tx.chefBooking.update({
        where: { id: booking.id },
        data: { status: 'COMPLETED' },
      });
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CHEF_BOOKING_PICKUP_VERIFIED',
      entityType: 'ChefBooking',
      entityId: booking.id,
    });

    res.json({ success: true, data: updated });
  })
);
