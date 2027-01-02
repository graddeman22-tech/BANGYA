import { Router } from 'express';
import { z } from 'zod';
import { BANGYA_CONSTANTS, calculateCommissionPaise, formatINR } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { Errors } from '../../utils/errors.js';
import {
  generateNumericOtp,
  generateOpaqueToken,
  sha256,
  timingSafeEqualHex,
} from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';
import { generateCode } from '../../utils/calendarSync.js';

export const chefRouter = Router();

function isAdminRole(role: string) {
  return role === 'ADMIN' || role === 'SUPER_ADMIN';
}

/**
 * Feature flag: Local Delivery is OFF by default.
 * When delivery_enabled platform setting is false, all delivery operations return 403.
 */
async function assertDeliveryEnabled() {
  const setting = await prisma.platformSetting.findUnique({ where: { key: 'delivery_enabled' } });
  const enabled = setting?.valueJson === true;
  if (!enabled) {
    throw Errors.forbidden(
      'Local delivery is not enabled. Self-pickup is the only fulfilment mode.'
    );
  }
}

const chefProfileSchema = z.object({
  specialty: z.string().min(2).max(120).optional(),
  yearsExperience: z.number().int().min(0).max(60).optional(),
  serviceRadiusKm: z.number().int().min(1).max(25).optional().default(5),
  isAvailableForBooking: z.boolean().optional().default(true),
  bio: z.string().max(1000).optional(),
  hourlyRatePaise: z.number().int().min(0).max(5_000_000).optional(),
});

const dishPricingRuleSchema = z
  .object({
    kitchenId: z.string().uuid(),
    slotId: z.string().uuid().optional().nullable(),
    dishName: z.string().min(2).max(120),
    basePricePaise: z.number().int().min(0).max(1_000_000),
    perHeadPricePaise: z.number().int().min(0).max(1_000_000).optional().nullable(),
    minHeadcount: z.number().int().min(1).max(50).default(1),
    maxHeadcount: z.number().int().min(1).max(50).default(10),
    durationHours: z.number().int().min(1).max(24).optional(),
    isActive: z.boolean().default(true),
  })
  .refine((v) => v.maxHeadcount >= v.minHeadcount, {
    message: 'maxHeadcount must be greater than or equal to minHeadcount',
    path: ['maxHeadcount'],
  });

const dishPricingRuleUpdateSchema = z
  .object({
    dishName: z.string().min(2).max(120).optional(),
    basePricePaise: z.number().int().min(0).max(1_000_000).optional(),
    perHeadPricePaise: z.number().int().min(0).max(1_000_000).optional().nullable(),
    minHeadcount: z.number().int().min(1).max(50).optional(),
    maxHeadcount: z.number().int().min(1).max(50).optional(),
    durationHours: z.number().int().min(1).max(24).optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.minHeadcount === undefined ||
      v.maxHeadcount === undefined ||
      v.maxHeadcount >= v.minHeadcount,
    { message: 'maxHeadcount must be greater than or equal to minHeadcount', path: ['maxHeadcount'] }
  );

const chefBookingCheckoutSchema = z
  .object({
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
    confirmTestMode: z.boolean().optional().default(false),
  })
  .refine((v) => v.endTime > v.startTime, {
    message: 'endTime must be later than startTime',
    path: ['endTime'],
  });

const bookingStatusUpdateSchema = z.object({
  status: z.enum([
    'CONFIRMED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'COMPLETED',
    'CANCELLED',
    'REFUNDED',
  ]),
});

const verifyPickupSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit pickup OTP'),
});

// ─── Public Chef-at-Home Discovery Directory (no auth required) ──────────────

chefRouter.get(
  '/directory',
  asyncHandler(async (_req, res) => {
    const chefs = await prisma.chefProfile.findMany({
      where: { isAvailableForBooking: true },
      select: {
        id: true,
        specialty: true,
        yearsExperience: true,
        serviceRadiusKm: true,
        bio: true,
        hourlyRatePaise: true,
        isAvailableForBooking: true,
        user: {
          select: {
            fullName: true,
            partnerProfile: {
              select: {
                kycStatus: true,
                kitchens: {
                  where: { status: 'APPROVED' },
                  select: {
                    id: true,
                    slug: true,
                    name: true,
                    locality: true,
                    city: true,
                    lat: true,
                    lng: true,
                    coverImageUrl: true,
                    avgRating: true,
                    reviewCount: true,
                    fssaiVerified: true,
                    dishPricingRules: {
                      where: { isActive: true },
                      select: {
                        id: true,
                        dishName: true,
                        basePricePaise: true,
                        perHeadPricePaise: true,
                        minHeadcount: true,
                        maxHeadcount: true,
                        durationHours: true,
                      },
                      orderBy: { basePricePaise: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const deliverySetting = await prisma.platformSetting.findUnique({
      where: { key: 'delivery_enabled' },
    });

    res.json({
      success: true,
      data: {
        deliveryEnabled: deliverySetting?.valueJson === true,
        razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
        razorpayMode: env.RAZORPAY_MODE,
        chefs: chefs.map((c) => {
          const primaryKitchen = c.user.partnerProfile?.kitchens[0] ?? null;
          return {
            id: c.id,
            fullName: c.user.fullName,
            specialty: c.specialty,
            yearsExperience: c.yearsExperience,
            serviceRadiusKm: c.serviceRadiusKm,
            bio: c.bio,
            hourlyRatePaise: c.hourlyRatePaise,
            kycVerified: c.user.partnerProfile?.kycStatus === 'APPROVED',
            kitchen: primaryKitchen
              ? {
                  id: primaryKitchen.id,
                  slug: primaryKitchen.slug,
                  name: primaryKitchen.name,
                  locality: primaryKitchen.locality,
                  city: primaryKitchen.city,
                  lat: primaryKitchen.lat,
                  lng: primaryKitchen.lng,
                  coverImageUrl: primaryKitchen.coverImageUrl,
                  avgRating: primaryKitchen.avgRating,
                  reviewCount: primaryKitchen.reviewCount,
                  fssaiVerified: primaryKitchen.fssaiVerified,
                }
              : null,
            pricingRules: primaryKitchen?.dishPricingRules ?? [],
          };
        }),
      },
    });
  })
);

// Public read for active dish pricing rules for an approved kitchen
chefRouter.get(
  '/pricing-rules/:kitchenId',
  asyncHandler(async (req, res) => {
    const kitchenId = z.string().uuid().parse(req.params.kitchenId);
    const rules = await prisma.dishPricingRule.findMany({
      where: { kitchenId, isActive: true },
      include: {
        slot: {
          select: {
            id: true,
            label: true,
            type: true,
            pickupWindowStart: true,
            pickupWindowEnd: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: rules });
  })
);

// ─── Authenticated Chef-at-Home Routes ───────────────────────────────────────

chefRouter.use(requireAuth);

// ─── Chef Profile CRUD (partner/chef owns their chef profile) ────────────────

chefRouter.get(
  '/profile',
  asyncHandler(async (req, res) => {
    const profile = await prisma.chefProfile.findUnique({
      where: { userId: req.user!.id },
      include: {
        bookings: {
          orderBy: { serviceDate: 'asc' },
          take: 30,
          include: {
            customer: { select: { id: true, fullName: true } },
            kitchen: { select: { id: true, name: true, slug: true } },
            dishPricingRule: { select: { id: true, dishName: true } },
          },
        },
      },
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
      data: {
        userId: req.user!.id,
        specialty: req.body.specialty,
        yearsExperience: req.body.yearsExperience,
        serviceRadiusKm: req.body.serviceRadiusKm,
        isAvailableForBooking: req.body.isAvailableForBooking,
        bio: req.body.bio,
        hourlyRatePaise: req.body.hourlyRatePaise,
      },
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
      data: {
        specialty: req.body.specialty,
        yearsExperience: req.body.yearsExperience,
        serviceRadiusKm: req.body.serviceRadiusKm,
        isAvailableForBooking: req.body.isAvailableForBooking,
        bio: req.body.bio,
        hourlyRatePaise: req.body.hourlyRatePaise,
      },
    });
    res.json({ success: true, data: updated });
  })
);

// Admin-only commission override (never writable by partners/customers)
chefRouter.patch(
  '/admin/profiles/:id/commission',
  requireRole('ADMIN', 'SUPER_ADMIN'),
  validateBody(z.object({ commissionBps: z.number().int().min(0).max(5000) })),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const updated = await prisma.chefProfile.update({
      where: { id },
      data: { commissionBps: req.body.commissionBps },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CHEF_COMMISSION_UPDATED',
      entityType: 'ChefProfile',
      entityId: id,
      meta: { commissionBps: req.body.commissionBps },
    });
    res.json({ success: true, data: updated });
  })
);

// ─── Dish Pricing Rules (Model B dynamic pricing) ────────────────────────────

chefRouter.post(
  '/pricing-rules',
  validateBody(dishPricingRuleSchema),
  asyncHandler(async (req, res) => {
    const kitchen = await prisma.kitchen.findUnique({
      where: { id: req.body.kitchenId },
      select: { partnerProfile: { select: { userId: true } } },
    });
    if (!kitchen) throw Errors.notFound('Kitchen not found');
    if (!isAdminRole(req.user!.role) && kitchen.partnerProfile.userId !== req.user!.id) {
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

chefRouter.patch(
  '/pricing-rules/:id',
  validateBody(dishPricingRuleUpdateSchema),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const existing = await prisma.dishPricingRule.findUnique({
      where: { id },
      include: { kitchen: { select: { partnerProfile: { select: { userId: true } } } } },
    });
    if (!existing) throw Errors.notFound('Pricing rule not found');
    if (!isAdminRole(req.user!.role) && existing.kitchen.partnerProfile.userId !== req.user!.id) {
      throw Errors.forbidden('Cannot update pricing rules for another partner kitchen');
    }
    const minHc = req.body.minHeadcount ?? existing.minHeadcount;
    const maxHc = req.body.maxHeadcount ?? existing.maxHeadcount;
    if (maxHc < minHc) {
      throw Errors.badRequest('maxHeadcount must be greater than or equal to minHeadcount');
    }

    const updated = await prisma.dishPricingRule.update({
      where: { id },
      data: req.body,
    });
    res.json({ success: true, data: updated });
  })
);

chefRouter.delete(
  '/pricing-rules/:id',
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const existing = await prisma.dishPricingRule.findUnique({
      where: { id },
      include: { kitchen: { select: { partnerProfile: { select: { userId: true } } } } },
    });
    if (!existing) throw Errors.notFound('Pricing rule not found');
    if (!isAdminRole(req.user!.role) && existing.kitchen.partnerProfile.userId !== req.user!.id) {
      throw Errors.forbidden('Cannot delete pricing rules for another partner kitchen');
    }
    await prisma.dishPricingRule.update({
      where: { id },
      data: { isActive: false },
    });
    res.json({ success: true, data: { id, isActive: false } });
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
      kitchenId: requestedKitchenId,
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
      confirmTestMode = false,
    } = req.body;

    // Delivery must be explicitly enabled via platform setting feature flag
    if (isDelivery) {
      await assertDeliveryEnabled();
    }

    const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
    if (env.RAZORPAY_MODE === 'live' && !razorpayConfigured) {
      throw Errors.badRequest(
        'Live Razorpay keys are not configured. Configure credentials before accepting live payments.'
      );
    }

    // Validate chef profile exists and is available
    const chefProfile = await prisma.chefProfile.findUnique({
      where: { id: chefProfileId },
      select: {
        id: true,
        userId: true,
        isAvailableForBooking: true,
        commissionBps: true,
        hourlyRatePaise: true,
        user: { select: { fullName: true } },
      },
    });
    if (!chefProfile || !chefProfile.isAvailableForBooking) {
      throw Errors.notFound('Chef not available for booking');
    }

    if (chefProfile.userId === userId) {
      throw Errors.badRequest('You cannot book yourself as a home chef.');
    }

    // Validate pricing rule and compute amount in integer paise server-side
    let basePricePaise = (chefProfile.hourlyRatePaise ?? 0) * durationHours;
    let perHeadPricePaise: number | null = null;
    let effectiveDurationHours = durationHours;
    let effectiveKitchenId = requestedKitchenId ?? null;
    let dishLabel = `Chef-at-Home Booking (${chefProfile.user.fullName})`;

    if (dishPricingRuleId) {
      const rule = await prisma.dishPricingRule.findUnique({
        where: { id: dishPricingRuleId },
        select: {
          id: true,
          dishName: true,
          basePricePaise: true,
          perHeadPricePaise: true,
          minHeadcount: true,
          maxHeadcount: true,
          isActive: true,
          durationHours: true,
          kitchenId: true,
        },
      });
      if (!rule || !rule.isActive) {
        throw Errors.notFound('Pricing rule not found or inactive');
      }
      if (effectiveKitchenId && effectiveKitchenId !== rule.kitchenId) {
        throw Errors.badRequest('Selected pricing rule does not belong to the chosen kitchen');
      }
      if (headcount < rule.minHeadcount || headcount > rule.maxHeadcount) {
        throw Errors.badRequest(
          `Headcount must be between ${rule.minHeadcount} and ${rule.maxHeadcount}`
        );
      }
      effectiveKitchenId = rule.kitchenId;
      dishLabel = rule.dishName;
      basePricePaise = rule.basePricePaise;
      perHeadPricePaise = rule.perHeadPricePaise ?? null;
      if (rule.durationHours && !durationHours) {
        effectiveDurationHours = rule.durationHours;
      }
    }

    const perHeadTotalPaise = perHeadPricePaise ? perHeadPricePaise * headcount : 0;
    const subtotalPaise = basePricePaise + perHeadTotalPaise;
    const taxPaise = 0;
    const commissionBps = chefProfile.commissionBps ?? BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS;
    const commissionPaise = calculateCommissionPaise(subtotalPaise, commissionBps);
    const totalPaise = subtotalPaise + taxPaise;
    const netPayablePaise = totalPaise - commissionPaise;

    // Enforce 1 KM PostGIS radius for self-pickup bookings when tied to a kitchen
    if (!isDelivery && effectiveKitchenId) {
      const distRows = await prisma.$queryRaw<Array<{ dist_m: number }>>`
        SELECT ST_Distance(
          location,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        )::int AS dist_m
        FROM "Kitchen"
        WHERE id = ${effectiveKitchenId}
      `;
      if (!distRows.length) {
        throw Errors.notFound('Kitchen not found');
      }
      const distanceMeters = distRows[0].dist_m ?? 0;
      if (distanceMeters > BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS) {
        throw Errors.badRequest(
          `This kitchen is ${distanceMeters}m away. Self-pickup bookings are limited to ${BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS}m.`
        );
      }
    }

    const idemKey =
      idempotencyKey ?? `chef-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey: idemKey },
      include: { chefBooking: true },
    });
    if (existingPayment?.chefBooking) {
      res.json({
        success: true,
        data: {
          chefBooking: existingPayment.chefBooking,
          payment: existingPayment,
          duplicate: true,
          testMode: existingPayment.gateway === 'razorpay_test_sim',
        },
      });
      return;
    }

    // Never simulate live payment capture silently: require explicit confirmTestMode when Razorpay is unconfigured
    const simulatedCapture = !razorpayConfigured && env.RAZORPAY_MODE !== 'live' && confirmTestMode;
    const paymentStatus = simulatedCapture ? 'CAPTURED' : 'CREATED';
    const bookingStatus = simulatedCapture ? 'CONFIRMED' : 'PENDING_PAYMENT';

    // Generate single-use 6-digit pickup OTP & QR token (both hashed at rest)
    const pickupOtp = generateNumericOtp(6);
    const pickupOtpHash = sha256(`${userId}:${pickupOtp}`);
    const qrTokenRaw = generateOpaqueToken(32);
    const qrTokenHash = sha256(qrTokenRaw);
    const serviceDateObj = new Date(`${serviceDate}T00:00:00.000Z`);
    const pickupExpiresAt = new Date(
      Math.max(Date.now() + 24 * 60 * 60 * 1000, serviceDateObj.getTime() + 36 * 60 * 60 * 1000)
    );

    const result = await prisma.$transaction(async (tx) => {
      // Atomic overlap check for the chef
      const overlapping = await tx.chefBooking.findFirst({
        where: {
          chefProfileId,
          serviceDate: serviceDateObj,
          status: { in: ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP'] },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
      });
      if (overlapping) {
        throw Errors.conflict('Chef already has a confirmed booking overlapping this time slot');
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
            dishPricingRuleId: dishPricingRuleId ?? null,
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
          kitchenId: effectiveKitchenId,
          dishPricingRuleId: dishPricingRuleId ?? null,
          serviceDate: serviceDateObj,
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

      // Dedicated ChefPickupToken avoids MealOrder FK violation
      await tx.chefPickupToken.create({
        data: {
          chefBookingId: booking.id,
          otpHash: pickupOtpHash,
          qrTokenHash,
          expiresAt: pickupExpiresAt,
          usedAt: null,
          attempts: 0,
          maxAttempts: 5,
        },
      });

      // Sync both customer & chef calendars
      await tx.calendarEvent.createMany({
        data: [
          {
            userId,
            kitchenId: effectiveKitchenId,
            title: `Chef Booking: ${dishLabel} (${chefProfile.user.fullName})`,
            description: `${headcount} guests · ${bookingCode} · ${simulatedCapture ? 'TEST MODE confirmed' : 'Awaiting payment'}`,
            eventType: 'COOKING_SCHEDULE',
            eventDate: serviceDateObj,
            startTime,
            endTime,
            status: bookingStatus,
            metaJson: { chefBookingId: booking.id, bookingCode },
          },
          {
            userId: chefProfile.userId,
            kitchenId: effectiveKitchenId,
            title: `Cook for ${req.user!.fullName}: ${dishLabel}`,
            description: `${headcount} guests · ${addressLine} · ${bookingCode}`,
            eventType: 'COOKING_SCHEDULE',
            eventDate: serviceDateObj,
            startTime,
            endTime,
            status: bookingStatus,
            metaJson: { chefBookingId: booking.id, bookingCode },
          },
        ],
      });

      return { booking, payment, pickupOtp: simulatedCapture ? pickupOtp : null };
    });

    await recordAuditLog({
      actorId: userId,
      actorRole: req.user!.role,
      action: 'CHEF_BOOKING_CHECKOUT',
      entityType: 'ChefBooking',
      entityId: result.booking.id,
      meta: {
        totalPaise,
        commissionPaise,
        netPayablePaise,
        isDelivery,
        testMode: !razorpayConfigured,
        simulatedCapture,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        chefBooking: result.booking,
        payment: {
          id: result.payment.id,
          reference: result.payment.reference,
          status: result.payment.status,
          gateway: result.payment.gateway,
          amountPaise: result.payment.amountPaise,
        },
        pickupOtp: result.pickupOtp,
        testMode: !razorpayConfigured,
        message: simulatedCapture
          ? 'Booking confirmed in TEST_MODE (no real payment charged).'
          : razorpayConfigured
            ? 'Payment order created. Complete Razorpay checkout to confirm booking.'
            : 'Booking created in PENDING_PAYMENT state. Razorpay keys are not configured; pass confirmTestMode=true to simulate sandbox confirmation.',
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
    const where = isAdminRole(req.user!.role)
      ? {}
      : {
          OR: [
            { customerId: req.user!.id },
            { chefProfile: { userId: req.user!.id } },
          ],
        };

    const bookings = await prisma.chefBooking.findMany({
      where,
      include: {
        customer: { select: { id: true, fullName: true } },
        chefProfile: {
          select: {
            id: true,
            userId: true,
            specialty: true,
            user: { select: { fullName: true } },
          },
        },
        dishPricingRule: { select: { id: true, dishName: true } },
        kitchen: { select: { id: true, name: true, slug: true, locality: true } },
        payment: {
          select: { id: true, reference: true, status: true, gateway: true, amountPaise: true, verifiedAt: true },
        },
        pickupToken: {
          select: { id: true, expiresAt: true, usedAt: true, attempts: true, maxAttempts: true },
        },
      },
      orderBy: [{ serviceDate: 'asc' }, { createdAt: 'desc' }],
      take: 50,
    });

    res.json({ success: true, data: bookings });
  })
);

chefRouter.patch(
  '/bookings/:id/status',
  validateBody(bookingStatusUpdateSchema),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const booking = await prisma.chefBooking.findUnique({
      where: { id },
      include: { chefProfile: { select: { userId: true } } },
    });
    if (!booking) throw Errors.notFound('Booking not found');

    const admin = isAdminRole(req.user!.role);
    const isChef = booking.chefProfile.userId === req.user!.id;
    const isCustomer = booking.customerId === req.user!.id;

    if (!admin && !isChef && !isCustomer) {
      throw Errors.forbidden('Not authorized to update this booking');
    }

    const { status } = req.body as z.infer<typeof bookingStatusUpdateSchema>;

    // Strict RBAC transitions: customers can only cancel before completion/refund
    if (!admin && !isChef) {
      if (status !== 'CANCELLED') {
        throw Errors.forbidden('Customers can only cancel pending or confirmed chef bookings.');
      }
      if (['COMPLETED', 'REFUNDED', 'CANCELLED'].includes(booking.status)) {
        throw Errors.badRequest(`Cannot cancel a booking in status ${booking.status}`);
      }
    }

    if (isChef && !admin && ['CONFIRMED', 'REFUNDED'].includes(status)) {
      throw Errors.forbidden(
        'Payment confirmation and refunds can only be applied by gateway webhooks or admins.'
      );
    }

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
      meta: { fromStatus: booking.status, toStatus: status },
    });

    res.json({ success: true, data: updated });
  })
);

// ─── Single-Use Pickup Token Verification (OTP) for Chef Bookings ────────────

chefRouter.post(
  '/bookings/:id/verify-pickup',
  validateBody(verifyPickupSchema),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const booking = await prisma.chefBooking.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, fullName: true } },
        chefProfile: { select: { userId: true } },
        pickupToken: true,
      },
    });
    if (!booking) throw Errors.notFound('Booking not found');

    // Only the assigned Chef or Admin/Super Admin can verify customer handover OTP
    if (!isAdminRole(req.user!.role) && booking.chefProfile.userId !== req.user!.id) {
      throw Errors.forbidden('Only the assigned chef or an admin can verify the pickup OTP');
    }

    const pickupToken = booking.pickupToken;
    if (!pickupToken) throw Errors.badRequest('No pickup token generated for this booking');
    if (pickupToken.usedAt) throw Errors.badRequest('Pickup token already consumed');
    if (pickupToken.attempts >= pickupToken.maxAttempts) {
      throw Errors.badRequest('Maximum OTP attempts reached. Contact support.');
    }
    if (new Date() > pickupToken.expiresAt) {
      throw Errors.badRequest('Pickup token has expired');
    }

    const providedHash = sha256(`${booking.customerId}:${req.body.otp}`);
    if (!timingSafeEqualHex(pickupToken.otpHash, providedHash)) {
      await prisma.chefPickupToken.update({
        where: { id: pickupToken.id },
        data: { attempts: { increment: 1 } },
      });
      throw Errors.badRequest('Invalid pickup OTP');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.chefPickupToken.update({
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
