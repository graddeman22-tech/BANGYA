import { Router } from 'express';
import { z } from 'zod';
import { BANGYA_CONSTANTS, calculateCommissionPaise, formatINR } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { Errors } from '../../utils/errors.js';
import { generateNumericOtp, generateOpaqueToken, sha256 } from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';
import { generateCode, startOfUtcDay, syncOrderCalendarEvents } from '../../utils/calendarSync.js';
import { env } from '../../config/env.js';

export const customerRouter = Router();
customerRouter.use(requireAuth);

const addressSchema = z.object({
  label: z.string().min(2).max(40),
  addressLine: z.string().min(5).max(200),
  landmark: z.string().max(120).optional().default(''),
  city: z.string().min(2).max(80),
  pincode: z.string().regex(/^\d{6}$/, 'Enter a valid 6-digit pincode'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().optional().default(false),
});

const consentSchema = z.object({
  whatsappOptIn: z.boolean().optional(),
  callOptIn: z.boolean().optional(),
});

const subscriptionCheckoutSchema = z.object({
  kitchenId: z.string().uuid(),
  slotId: z.string().uuid(),
  planType: z.enum(['FIFTEEN_DAY', 'MONTHLY']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pickupAddressSnapshot: z.string().min(3).max(240).optional(),
  customerLat: z.number().min(-90).max(90).optional(),
  customerLng: z.number().min(-180).max(180).optional(),
  confirmTestMode: z.boolean().optional().default(true),
  idempotencyKey: z.string().min(6).max(100).optional(),
});

const oneTimeOrderSchema = z.object({
  kitchenId: z.string().uuid(),
  slotId: z.string().uuid(),
  menuItemId: z.string().uuid(),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(240).optional(),
});

const rescheduleSchema = z.object({
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pickupTimeNote: z.string().min(2).max(120),
});

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(600).optional(),
});

const refundRequestSchema = z.object({
  paymentId: z.string().uuid(),
  mealOrderId: z.string().uuid().optional(),
  amountPaise: z.number().int().min(100).optional(),
  reason: z.string().min(10).max(600),
});

const ticketSchema = z.object({
  kitchenId: z.string().uuid().optional(),
  mealOrderId: z.string().uuid().optional(),
  category: z.enum([
    'FOOD_QUALITY',
    'MISSED_PICKUP',
    'PAYMENT_ISSUE',
    'REFUND_REQUEST',
    'KITCHEN_COMPLAINT',
    'OTHER',
  ]),
  subject: z.string().min(4).max(120),
  description: z.string().min(10).max(1500),
});

// ─── Profile, Addresses & Consent ────────────────────────────────────────────

customerRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const today = startOfUtcDay(0);

    const [user, orders, subscriptions, calendarEvents, notifications, tickets, addresses] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            role: true,
            whatsappOptIn: true,
            callOptIn: true,
            customerProfile: { select: { dietPref: true, bio: true } },
          },
        }),
        prisma.mealOrder.findMany({
          where: { customerId: userId },
          include: {
            kitchen: { select: { id: true, name: true, slug: true, locality: true, addressLine: true } },
            slot: { select: { type: true, label: true, pickupWindowStart: true, pickupWindowEnd: true } },
            pickupToken: { select: { expiresAt: true, usedAt: true } },
            review: { select: { id: true, rating: true, comment: true } },
          },
          orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
          take: 40,
        }),
        prisma.subscription.findMany({
          where: { customerId: userId },
          include: {
            kitchen: { select: { id: true, name: true, slug: true, locality: true } },
            slot: { select: { type: true, label: true, pickupWindowStart: true, pickupWindowEnd: true } },
            payment: { select: { reference: true, status: true, gateway: true, amountPaise: true, metadataJson: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.calendarEvent.findMany({
          where: { userId, eventDate: { gte: startOfUtcDay(-7) } },
          orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }],
          take: 60,
        }),
        prisma.notification.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 25,
        }),
        prisma.supportTicket.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          take: 20,
        }),
        prisma.customerAddress.findMany({
          where: { customerProfile: { userId } },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        }),
      ]);

    const upcomingOrders = orders.filter((o) => o.serviceDate >= today && o.prepStatus !== 'CANCELLED');

    res.json({
      success: true,
      data: {
        user,
        stats: {
          activeSubscriptions: subscriptions.filter((s) => s.status === 'ACTIVE').length,
          upcomingMeals: upcomingOrders.length,
          readyNow: upcomingOrders.filter((o) => o.prepStatus === 'READY_FOR_PICKUP' && o.pickupStatus === 'PENDING').length,
          unreadNotifications: notifications.filter((n) => !n.readAt).length,
        },
        orders,
        subscriptions,
        calendarEvents,
        notifications,
        tickets,
        addresses,
      },
    });
  })
);

customerRouter.patch(
  '/consent',
  validateBody(consentSchema),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(req.body.whatsappOptIn !== undefined ? { whatsappOptIn: req.body.whatsappOptIn } : {}),
        ...(req.body.callOptIn !== undefined ? { callOptIn: req.body.callOptIn } : {}),
      },
      select: { id: true, whatsappOptIn: true, callOptIn: true },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CUSTOMER_CONSENT_UPDATED',
      entityType: 'User',
      entityId: user.id,
      meta: req.body,
    });
    res.json({ success: true, data: user });
  })
);

customerRouter.post(
  '/addresses',
  validateBody(addressSchema),
  asyncHandler(async (req, res) => {
    let profile = await prisma.customerProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) {
      profile = await prisma.customerProfile.create({ data: { userId: req.user!.id } });
    }
    if (req.body.isDefault) {
      await prisma.customerAddress.updateMany({
        where: { customerProfileId: profile.id },
        data: { isDefault: false },
      });
    }
    const address = await prisma.customerAddress.create({
      data: {
        customerProfileId: profile.id,
        label: req.body.label,
        addressLine: req.body.addressLine,
        landmark: req.body.landmark || null,
        city: req.body.city,
        pincode: req.body.pincode,
        lat: req.body.lat,
        lng: req.body.lng,
        isDefault: req.body.isDefault,
      },
    });
    res.status(201).json({ success: true, data: address });
  })
);

customerRouter.delete(
  '/addresses/:id',
  asyncHandler(async (req, res) => {
    const profile = await prisma.customerProfile.findUnique({ where: { userId: req.user!.id } });
    if (!profile) throw Errors.notFound('Address not found');
    const deleted = await prisma.customerAddress.deleteMany({
      where: { id: String(req.params.id), customerProfileId: profile.id },
    });
    if (deleted.count === 0) throw Errors.notFound('Address not found');
    res.json({ success: true, data: { deleted: true } });
  })
);

// ─── Atomic Subscription Checkout (15-Day / Monthly) ─────────────────────────

customerRouter.post(
  '/subscriptions/checkout',
  validateBody(subscriptionCheckoutSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const {
      kitchenId,
      slotId,
      planType,
      startDate,
      pickupAddressSnapshot,
      customerLat,
      customerLng,
      confirmTestMode,
      idempotencyKey,
    } = req.body;

    const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
    if (env.RAZORPAY_MODE === 'live' && !razorpayConfigured) {
      throw Errors.badRequest(
        'Live Razorpay keys are not configured. Switch to test mode or configure credentials.'
      );
    }

    const kitchen = await prisma.kitchen.findUnique({
      where: { id: kitchenId },
      include: {
        partnerProfile: { select: { id: true, userId: true, commissionOverrideBps: true } },
        mealSlots: { where: { id: slotId, isActive: true } },
        menuItems: { where: { isAvailable: true, isSundaySpecial: false }, take: 5 },
      },
    });

    if (!kitchen || kitchen.status !== 'APPROVED') {
      throw Errors.notFound('Approved kitchen not found');
    }
    const slot = kitchen.mealSlots[0];
    if (!slot) throw Errors.notFound('Selected meal slot is not active');

    // Enforce 1 KM radius when coordinates are supplied
    let distanceMeters = 350;
    if (customerLat !== undefined && customerLng !== undefined) {
      const [{ dist_m }] = await prisma.$queryRaw<Array<{ dist_m: number }>>`
        SELECT ST_Distance(
          location,
          ST_SetSRID(ST_MakePoint(${customerLng}, ${customerLat}), 4326)::geography
        )::int AS dist_m
        FROM "Kitchen"
        WHERE id = ${kitchenId}
      `;
      distanceMeters = dist_m ?? 0;
      if (distanceMeters > BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS) {
        throw Errors.badRequest(
          `This kitchen is ${distanceMeters}m away. Self-pickup subscriptions are limited to ${BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS}m.`
        );
      }
    }

    const totalMeals = planType === 'MONTHLY' ? 30 : 15;
    const totalPaise = planType === 'MONTHLY' ? slot.monthlyPricePaise : slot.fifteenDayPricePaise;
    const unitPricePaise = Math.round(totalPaise / totalMeals);
    const commissionBps =
      kitchen.commissionBps ??
      kitchen.partnerProfile.commissionOverrideBps ??
      BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS;

    const start = startDate ? new Date(`${startDate}T00:00:00.000Z`) : startOfUtcDay(0);
    const end = new Date(start);
    end.setUTCDate(start.getUTCDate() + totalMeals - 1);

    const idemKey = idempotencyKey ?? `sub-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const existingPayment = await prisma.payment.findUnique({
      where: { idempotencyKey: idemKey },
      include: { subscription: true },
    });
    if (existingPayment?.subscription) {
      res.json({ success: true, data: { subscription: existingPayment.subscription, payment: existingPayment, duplicate: true } });
      return;
    }

    const simulatedCapture = !razorpayConfigured && confirmTestMode;
    const paymentStatus = simulatedCapture ? 'CAPTURED' : 'CREATED';
    const subStatus = simulatedCapture ? 'ACTIVE' : 'PENDING_PAYMENT';

    // Generate a 3-day rolling pickup preview OTP for the first meal (hashed at rest!)
    const firstOtp = generateNumericOtp(6);

    const result = await prisma.$transaction(async (tx) => {
      // Atomic DailyCapacity check for the start date
      let cap = await tx.dailyCapacity.findUnique({
        where: { kitchenId_slotId_serviceDate: { kitchenId, slotId, serviceDate: start } },
      });
      if (!cap) {
        cap = await tx.dailyCapacity.create({
          data: {
            kitchenId,
            slotId,
            serviceDate: start,
            totalQty: slot.defaultDailyCapacity,
            reservedQty: 0,
            isOpen: true,
          },
        });
      }
      if (!cap.isOpen || cap.reservedQty + 1 > cap.totalQty) {
        throw Errors.badRequest('Daily capacity is full for the selected start date');
      }
      await tx.dailyCapacity.update({
        where: { id: cap.id },
        data: { reservedQty: { increment: 1 } },
      });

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
            planType,
            kitchenName: kitchen.name,
            slotLabel: slot.label,
            testMode: !razorpayConfigured,
          },
        },
      });

      const subscription = await tx.subscription.create({
        data: {
          code: generateCode('SUB'),
          customerId: userId,
          kitchenId,
          slotId,
          planType,
          status: subStatus,
          startDate: start,
          endDate: end,
          totalMeals,
          unitPricePaise,
          subtotalPaise: totalPaise,
          taxPaise: 0,
          totalPaise,
          commissionBps,
          pickupAddressSnapshot:
            pickupAddressSnapshot ?? `${kitchen.addressLine}, ${kitchen.locality} ${kitchen.pincode}`,
          distanceMeters,
          paymentId: payment.id,
        },
      });

      // Seed the first 3 days of MealOrders immediately for instant schedule & calendar visibility
      const sampleItem = kitchen.menuItems[0];
      const createdOrders = [];
      for (let i = 0; i < Math.min(3, totalMeals); i += 1) {
        const svcDate = new Date(start);
        svcDate.setUTCDate(start.getUTCDate() + i);
        const otp = i === 0 ? firstOtp : generateNumericOtp(6);
        const order = await tx.mealOrder.create({
          data: {
            orderCode: generateCode('ORD'),
            subscriptionId: subscription.id,
            customerId: userId,
            kitchenId,
            slotId,
            menuItemId: sampleItem?.id ?? null,
            orderType: 'SUBSCRIPTION',
            serviceDate: svcDate,
            itemTitle: sampleItem?.name ?? `${slot.label} Home Meal`,
            pricePaise: unitPricePaise,
            prepStatus: 'SCHEDULED',
            pickupStatus: 'PENDING',
            pickupToken: {
              create: {
                otpHash: sha256(otp),
                qrTokenHash: sha256(generateOpaqueToken(24)),
                expiresAt: new Date(svcDate.getTime() + 36 * 60 * 60 * 1000),
              },
            },
          },
        });
        createdOrders.push({ order, otp });
      }

      // Notify customer & partner
      await tx.notification.createMany({
        data: [
          {
            userId,
            type: 'SUBSCRIPTION_ACTIVATED',
            title: simulatedCapture
              ? `Subscription Active (TEST MODE): ${kitchen.name}`
              : `Subscription Created: ${kitchen.name}`,
            body: `${planType === 'MONTHLY' ? '30-day' : '15-day'} ${slot.label} plan (${formatINR(totalPaise)}) booked. Pickup OTP for your first meal: ${firstOtp}.`,
            dataJson: { subscriptionId: subscription.id, kitchenId, firstMealOtp: firstOtp },
          },
          {
            userId: kitchen.partnerProfile.userId,
            type: 'NEW_SUBSCRIPTION',
            title: `New ${planType === 'MONTHLY' ? 'Monthly' : '15-Day'} Subscriber`,
            body: `${req.user!.fullName} joined ${slot.label} starting ${start.toISOString().slice(0, 10)}.`,
            dataJson: { subscriptionId: subscription.id, kitchenId },
          },
        ],
      });

      return { subscription, payment, createdOrders };
    });

    // Sync calendar events for the created meals
    await Promise.all(
      result.createdOrders.map(({ order }) =>
        syncOrderCalendarEvents({
          mealOrderId: order.id,
          customerId: userId,
          partnerUserId: kitchen.partnerProfile.userId,
          kitchenId,
          kitchenName: kitchen.name,
          customerName: req.user!.fullName,
          subscriptionId: result.subscription.id,
          itemTitle: order.itemTitle,
          serviceDate: order.serviceDate,
          startTime: slot.pickupWindowStart,
          endTime: slot.pickupWindowEnd,
          eventType: 'MEAL_PICKUP',
          status: 'SCHEDULED',
        })
      )
    );

    await recordAuditLog({
      actorId: userId,
      actorRole: req.user!.role,
      action: 'SUBSCRIPTION_CHECKOUT',
      entityType: 'Subscription',
      entityId: result.subscription.id,
      meta: {
        planType,
        totalPaise,
        commissionBps,
        commissionPaise: calculateCommissionPaise(totalPaise, commissionBps),
        testMode: !razorpayConfigured,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        subscription: result.subscription,
        payment: result.payment,
        firstMealOtp: firstOtp,
        testMode: !razorpayConfigured,
        message: simulatedCapture
          ? 'Subscription activated in TEST MODE (no real card charged). Add Razorpay keys to enable live checkout.'
          : 'Razorpay payment order required to complete activation.',
      },
    });
  })
);

// ─── One-Time / Sunday Special Order ─────────────────────────────────────────

customerRouter.post(
  '/orders/one-time',
  validateBody(oneTimeOrderSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const { kitchenId, slotId, menuItemId, serviceDate, notes } = req.body;

    const [kitchen, item, slot] = await Promise.all([
      prisma.kitchen.findUnique({
        where: { id: kitchenId },
        include: { partnerProfile: { select: { userId: true } } },
      }),
      prisma.menuItem.findUnique({ where: { id: menuItemId } }),
      prisma.mealSlot.findUnique({ where: { id: slotId } }),
    ]);

    if (!kitchen || kitchen.status !== 'APPROVED') throw Errors.notFound('Approved kitchen not found');
    if (!item || item.kitchenId !== kitchenId || !item.isAvailable) {
      throw Errors.badRequest('This dish is currently unavailable');
    }
    if (!slot || slot.kitchenId !== kitchenId) throw Errors.notFound('Meal slot not found');

    const svcDate = serviceDate ? new Date(`${serviceDate}T00:00:00.000Z`) : startOfUtcDay(0);
    const otp = generateNumericOtp(6);

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.mealOrder.create({
        data: {
          orderCode: generateCode('ORD'),
          customerId: userId,
          kitchenId,
          slotId,
          menuItemId: item.id,
          orderType: item.isSundaySpecial ? 'SUNDAY_SPECIAL' : 'SUBSCRIPTION',
          serviceDate: svcDate,
          itemTitle: item.name,
          pricePaise: item.pricePaise,
          prepStatus: 'SCHEDULED',
          pickupStatus: 'PENDING',
          notes: notes ?? 'One-time order (TEST MODE checkout)',
          pickupToken: {
            create: {
              otpHash: sha256(otp),
              qrTokenHash: sha256(generateOpaqueToken(24)),
              expiresAt: new Date(svcDate.getTime() + 36 * 60 * 60 * 1000),
            },
          },
        },
      });

      await tx.notification.createMany({
        data: [
          {
            userId,
            type: 'ORDER_PLACED',
            title: `Order Placed: ${item.name}`,
            body: `${kitchen.name} · Pickup OTP: ${otp} · ${slot.pickupWindowStart}–${slot.pickupWindowEnd}`,
            dataJson: { mealOrderId: created.id, otp },
          },
          {
            userId: kitchen.partnerProfile.userId,
            type: 'NEW_ORDER',
            title: `New Order: ${item.name}`,
            body: `${req.user!.fullName} ordered ${item.name} for ${svcDate.toISOString().slice(0, 10)}.`,
            dataJson: { mealOrderId: created.id },
          },
        ],
      });

      return created;
    });

    await syncOrderCalendarEvents({
      mealOrderId: order.id,
      customerId: userId,
      partnerUserId: kitchen.partnerProfile.userId,
      kitchenId,
      kitchenName: kitchen.name,
      customerName: req.user!.fullName,
      itemTitle: item.name,
      serviceDate: svcDate,
      startTime: slot.pickupWindowStart,
      endTime: slot.pickupWindowEnd,
      eventType: 'MEAL_PICKUP',
      status: 'SCHEDULED',
      note: notes ?? null,
    });

    res.status(201).json({
      success: true,
      data: { order, pickupOtp: otp },
    });
  })
);

// ─── Reschedule & Pause Meals ────────────────────────────────────────────────

customerRouter.post(
  '/orders/:id/reschedule',
  validateBody(rescheduleSchema),
  asyncHandler(async (req, res) => {
    const order = await prisma.mealOrder.findFirst({
      where: { id: String(req.params.id), customerId: req.user!.id },
      include: {
        kitchen: { include: { partnerProfile: { select: { userId: true } } } },
        slot: true,
      },
    });
    if (!order) throw Errors.notFound('Order not found');
    if (order.pickupStatus === 'PICKED_UP') throw Errors.badRequest('Cannot reschedule a completed order');

    const newDate = req.body.serviceDate ? new Date(`${req.body.serviceDate}T00:00:00.000Z`) : order.serviceDate;
    const updated = await prisma.mealOrder.update({
      where: { id: order.id },
      data: {
        serviceDate: newDate,
        notes: [order.notes, `Rescheduled: ${req.body.pickupTimeNote}`].filter(Boolean).join(' · '),
      },
    });

    await syncOrderCalendarEvents({
      mealOrderId: order.id,
      customerId: req.user!.id,
      partnerUserId: order.kitchen.partnerProfile.userId,
      kitchenId: order.kitchenId,
      kitchenName: order.kitchen.name,
      customerName: req.user!.fullName,
      subscriptionId: order.subscriptionId,
      itemTitle: order.itemTitle,
      serviceDate: newDate,
      startTime: req.body.pickupTimeNote,
      endTime: order.slot.pickupWindowEnd,
      eventType: 'MEAL_RESCHEDULED',
      status: 'RESCHEDULED',
      note: req.body.pickupTimeNote,
    });

    await prisma.notification.create({
      data: {
        userId: order.kitchen.partnerProfile.userId,
        type: 'ORDER_RESCHEDULED',
        title: `Pickup Rescheduled: ${req.user!.fullName}`,
        body: `${order.itemTitle} updated to ${newDate.toISOString().slice(0, 10)} (${req.body.pickupTimeNote}).`,
        dataJson: { mealOrderId: order.id },
      },
    });

    res.json({ success: true, data: updated });
  })
);

customerRouter.post(
  '/orders/:id/pause',
  asyncHandler(async (req, res) => {
    const order = await prisma.mealOrder.findFirst({
      where: { id: String(req.params.id), customerId: req.user!.id },
      include: { kitchen: { include: { partnerProfile: { select: { userId: true } } } }, slot: true },
    });
    if (!order) throw Errors.notFound('Order not found');
    if (order.prepStatus === 'READY_FOR_PICKUP' || order.pickupStatus === 'PICKED_UP') {
      throw Errors.badRequest('Cannot pause a meal that is already ready or picked up');
    }

    const updated = await prisma.mealOrder.update({
      where: { id: order.id },
      data: { prepStatus: 'PAUSED', pausedAt: new Date() },
    });

    await syncOrderCalendarEvents({
      mealOrderId: order.id,
      customerId: req.user!.id,
      partnerUserId: order.kitchen.partnerProfile.userId,
      kitchenId: order.kitchenId,
      kitchenName: order.kitchen.name,
      customerName: req.user!.fullName,
      subscriptionId: order.subscriptionId,
      itemTitle: order.itemTitle,
      serviceDate: order.serviceDate,
      startTime: order.slot.pickupWindowStart,
      endTime: order.slot.pickupWindowEnd,
      eventType: 'MEAL_PAUSED',
      status: 'PAUSED',
    });

    res.json({ success: true, data: updated });
  })
);

// ─── Reviews, Notifications & Support Tickets ────────────────────────────────

customerRouter.post(
  '/orders/:id/review',
  validateBody(reviewSchema),
  asyncHandler(async (req, res) => {
    const order = await prisma.mealOrder.findFirst({
      where: { id: String(req.params.id), customerId: req.user!.id },
    });
    if (!order) throw Errors.notFound('Order not found');

    const review = await prisma.review.upsert({
      where: { mealOrderId: order.id },
      create: {
        customerId: req.user!.id,
        kitchenId: order.kitchenId,
        mealOrderId: order.id,
        rating: req.body.rating,
        comment: req.body.comment ?? null,
      },
      update: {
        rating: req.body.rating,
        comment: req.body.comment ?? null,
      },
    });

    const agg = await prisma.review.aggregate({
      where: { kitchenId: order.kitchenId, isHidden: false },
      _avg: { rating: true },
      _count: { id: true },
    });
    await prisma.kitchen.update({
      where: { id: order.kitchenId },
      data: {
        avgRating: Number((agg._avg.rating ?? 0).toFixed(2)),
        reviewCount: agg._count.id,
      },
    });

    res.status(201).json({ success: true, data: review });
  })
);

customerRouter.post(
  '/notifications/:id/read',
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({
      where: { id: String(req.params.id), userId: req.user!.id },
      data: { readAt: new Date() },
    });
    res.json({ success: true });
  })
);

// ─── Pickup OTP Retrieval (owner-only single-use rotation) ───────────────────

customerRouter.get(
  '/orders/:id/pickup-otp',
  asyncHandler(async (req, res) => {
    const order = await prisma.mealOrder.findFirst({
      where: { id: String(req.params.id), customerId: req.user!.id },
      include: { pickupToken: true, kitchen: { select: { name: true } } },
    });
    if (!order) throw Errors.notFound('Order not found');
    if (order.pickupStatus === 'PICKED_UP') throw Errors.badRequest('This meal has already been picked up');
    if (order.prepStatus === 'CANCELLED') throw Errors.badRequest('This meal was cancelled');
    if (!order.pickupToken || order.pickupToken.usedAt) {
      throw Errors.badRequest('No active pickup token for this order');
    }

    // OTP is hashed at rest, so re-issuing rotates the hash. The token stays
    // single-use and expiring; attempts reset only because the code changed.
    const otp = generateNumericOtp(6);
    const now = new Date();
    const expiresAt =
      order.pickupToken.expiresAt > now
        ? order.pickupToken.expiresAt
        : new Date(now.getTime() + 12 * 60 * 60 * 1000);
    await prisma.pickupToken.update({
      where: { id: order.pickupToken.id },
      data: { otpHash: sha256(otp), attempts: 0, expiresAt },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'CUSTOMER_PICKUP_OTP_ROTATED',
      entityType: 'MealOrder',
      entityId: order.id,
    });

    res.json({
      success: true,
      data: {
        orderId: order.id,
        orderCode: order.orderCode,
        otp,
        expiresAt,
        kitchenName: order.kitchen.name,
      },
    });
  })
);

// ─── Refund Requests (customer-initiated, admin-reviewed) ────────────────────

customerRouter.post(
  '/refunds',
  validateBody(refundRequestSchema),
  asyncHandler(async (req, res) => {
    const userId = req.user!.id;
    const payment = await prisma.payment.findFirst({
      where: { id: req.body.paymentId, customerId: userId },
      include: { refunds: true },
    });
    if (!payment) throw Errors.notFound('Payment not found');
    if (payment.status !== 'CAPTURED') {
      throw Errors.badRequest('Refunds can only be requested for captured payments');
    }

    const blockedPaise = payment.refunds
      .filter((r) => r.status !== 'REJECTED' && r.status !== 'FAILED')
      .reduce((sum, r) => sum + r.amountPaise, 0);
    const refundablePaise = payment.amountPaise - blockedPaise;
    if (refundablePaise <= 0) {
      throw Errors.conflict('This payment is already fully refunded');
    }

    const amountPaise = Math.min(req.body.amountPaise ?? refundablePaise, refundablePaise);

    const refund = await prisma.refund.create({
      data: {
        refundRef: generateCode('RFD'),
        paymentId: payment.id,
        mealOrderId: req.body.mealOrderId ?? null,
        amountPaise,
        reason: req.body.reason,
        status: 'REQUESTED',
        requestedById: userId,
      },
    });

    await recordAuditLog({
      actorId: userId,
      actorRole: req.user!.role,
      action: 'CUSTOMER_REFUND_REQUESTED',
      entityType: 'Refund',
      entityId: refund.id,
      meta: { paymentId: payment.id, amountPaise, refundablePaise },
    });

    res.status(201).json({ success: true, data: refund });
  })
);

customerRouter.post(
  '/tickets',
  validateBody(ticketSchema),
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.create({
      data: {
        ticketCode: generateCode('TKT'),
        userId: req.user!.id,
        kitchenId: req.body.kitchenId ?? null,
        mealOrderId: req.body.mealOrderId ?? null,
        category: req.body.category,
        subject: req.body.subject,
        description: req.body.description,
      },
    });
    res.status(201).json({ success: true, data: ticket });
  })
);
