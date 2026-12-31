import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { BANGYA_CONSTANTS, calculateCommissionPaise, maskAccountNumber } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { Errors } from '../../utils/errors.js';
import { sha256, timingSafeEqualHex } from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';
import { startOfUtcDay, syncOrderCalendarEvents } from '../../utils/calendarSync.js';
import { sendTransactionalWhatsAppNotification } from '../whatsapp/whatsapp.service.js';

export const partnerRouter = Router();
partnerRouter.use(requireAuth, requireRole('PARTNER', 'ADMIN'));

const menuItemCreateSchema = z.object({
  kitchenId: z.string().uuid().optional(),
  slotId: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(100),
  description: z.string().min(5).max(500),
  ingredients: z.string().max(300).optional().nullable(),
  allergens: z.array(z.string().max(40)).optional().default([]),
  dietType: z.enum(['VEG', 'NON_VEG', 'EGG', 'JAIN']).default('VEG'),
  pricePaise: z.number().int().min(1000).max(500000),
  isSundaySpecial: z.boolean().optional().default(false),
  isAvailable: z.boolean().optional().default(true),
  imageUrl: z.string().max(400).optional().nullable(),
});

const menuItemUpdateSchema = menuItemCreateSchema.partial();

const kitchenUpdateSchema = z.object({
  name: z.string().min(3).max(120).optional(),
  tagline: z.string().max(160).optional(),
  description: z.string().min(10).max(1200).optional(),
  pickupInstructions: z.string().max(400).optional(),
  fssaiNumber: z.string().max(30).optional(),
});

const orderStatusSchema = z.object({
  prepStatus: z.enum(['SCHEDULED', 'PREPARING', 'READY_FOR_PICKUP', 'CANCELLED']),
});

const verifyPickupSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit pickup OTP'),
});

const capacitySchema = z.object({
  kitchenId: z.string().uuid(),
  slotId: z.string().uuid(),
  serviceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalQty: z.number().int().min(0).max(500),
  isOpen: z.boolean().default(true),
});

const mediaUploadSchema = z.object({
  kitchenId: z.string().uuid().optional(),
  type: z.enum(['PHOTO', 'VIDEO', 'MODEL_3D']).default('VIDEO'),
  title: z.string().min(2).max(120),
  fileName: z.string().min(2).max(120),
  mimeType: z.string().min(3).max(80),
  fileSizeBytes: z.number().int().min(1).max(250_000_000),
  notes: z.string().max(400).optional(),
  dataBase64: z.string().max(5_000_000).optional(),
});

const kycSubmitSchema = z.object({
  fssaiNumber: z.string().min(6).max(30),
  bankAccountHolder: z.string().min(3).max(120),
  bankAccountNumber: z.string().min(6).max(40).regex(/^\d{6,40}$/, 'Enter a valid bank account number'),
  bankIfsc: z.string().min(6).max(15).regex(/^[A-Za-z]{4}0[A-Z\da-z]{6}$/, 'Enter a valid IFSC code'),
  bankName: z.string().min(2).max(120).optional(),
  documents: z
    .array(
      z.object({
        type: z.enum(['ID_PROOF', 'ADDRESS_PROOF', 'FSSAI_LICENSE', 'BANK_PROOF', 'KITCHEN_PHOTO']),
        fileName: z.string().min(2).max(120),
        fileUrl: z.string().min(3).max(400),
        mimeType: z.string().min(3).max(80),
      })
    )
    .min(1)
    .max(10),
});

interface KycDocumentInput {
  type: 'ID_PROOF' | 'ADDRESS_PROOF' | 'FSSAI_LICENSE' | 'BANK_PROOF' | 'KITCHEN_PHOTO';
  fileName: string;
  fileUrl: string;
  mimeType: string;
}

async function getPartnerScope(userId: string, role: string) {
  let partner = await prisma.partnerProfile.findUnique({
    where: { userId },
    include: { kitchens: { include: { mealSlots: true } } },
  });
  // Admins viewing /partner see the first approved kitchen for ops inspection
  if (!partner && role === 'ADMIN') {
    partner = await prisma.partnerProfile.findFirst({
      include: { kitchens: { include: { mealSlots: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }
  return partner;
}

partnerRouter.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    if (!partner) {
      res.json({
        success: true,
        data: {
          partner: null,
          kitchens: [],
          menuItems: [],
          orders: [],
          subscriptions: [],
          calendarEvents: [],
          ledgerEntries: [],
          settlements: [],
          media: [],
          stats: { todayMeals: 0, readyNow: 0, activeSubs: 0, netBalancePaise: 0 },
        },
      });
      return;
    }

    const kitchenIds = partner.kitchens.map((k) => k.id);
    const today = startOfUtcDay(0);

    const [menuItems, orders, subscriptions, calendarEvents, ledgerEntries, settlements, media] =
      await Promise.all([
        kitchenIds.length
          ? prisma.menuItem.findMany({
              where: { kitchenId: { in: kitchenIds } },
              include: { slot: { select: { id: true, label: true, type: true } } },
              orderBy: [{ isSundaySpecial: 'asc' }, { createdAt: 'desc' }],
            })
          : [],
        kitchenIds.length
          ? prisma.mealOrder.findMany({
              where: { kitchenId: { in: kitchenIds } },
              include: {
                customer: { select: { id: true, fullName: true, phone: true } },
                slot: { select: { type: true, label: true, pickupWindowStart: true, pickupWindowEnd: true } },
                kitchen: { select: { name: true } },
              },
              orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
              take: 50,
            })
          : [],
        kitchenIds.length
          ? prisma.subscription.findMany({
              where: { kitchenId: { in: kitchenIds } },
              include: {
                customer: { select: { fullName: true, email: true } },
                slot: { select: { type: true, label: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: 40,
            })
          : [],
        prisma.calendarEvent.findMany({
          where: {
            OR: [{ userId: req.user!.id }, ...(kitchenIds.length ? [{ kitchenId: { in: kitchenIds } }] : [])],
            eventDate: { gte: startOfUtcDay(-3) },
          },
          orderBy: [{ eventDate: 'asc' }, { startTime: 'asc' }],
          take: 60,
        }),
        prisma.partnerLedgerEntry.findMany({
          where: { partnerProfileId: partner.id },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        prisma.settlement.findMany({
          where: { partnerProfileId: partner.id },
          orderBy: { weekStart: 'desc' },
          take: 12,
        }),
        kitchenIds.length
          ? prisma.kitchenMedia.findMany({
              where: { kitchenId: { in: kitchenIds } },
              orderBy: { createdAt: 'desc' },
              take: 20,
            })
          : [],
      ]);

    let credits = 0;
    let debits = 0;
    for (const e of ledgerEntries) {
      if (e.type === 'SALE_CREDIT' || e.type === 'ADJUSTMENT_CREDIT') credits += e.amountPaise;
      else debits += e.amountPaise;
    }

    const todayOrders = orders.filter((o) => o.serviceDate.getTime() === today.getTime());

    res.json({
      success: true,
      data: {
        partner: {
          id: partner.id,
          kycStatus: partner.kycStatus,
          fssaiNumber: partner.fssaiNumber,
          bankName: partner.bankName,
          bankAccountMasked: partner.bankAccountMasked,
          bankVerified: partner.bankVerified,
        },
        kitchens: partner.kitchens,
        menuItems,
        orders,
        subscriptions,
        calendarEvents,
        ledgerEntries,
        settlements,
        media,
        stats: {
          todayMeals: todayOrders.length,
          readyNow: todayOrders.filter((o) => o.prepStatus === 'READY_FOR_PICKUP' && o.pickupStatus === 'PENDING').length,
          activeSubs: subscriptions.filter((s) => s.status === 'ACTIVE').length,
          netBalancePaise: Math.max(0, credits - debits),
          grossCreditsPaise: credits,
          totalDebitsPaise: debits,
        },
      },
    });
  })
);

partnerRouter.patch(
  '/kitchen/:id',
  validateBody(kitchenUpdateSchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const kitchen = partner?.kitchens.find((k) => k.id === String(req.params.id));
    if (!kitchen && req.user!.role !== 'ADMIN') throw Errors.forbidden('Not your kitchen');

    const updated = await prisma.kitchen.update({
      where: { id: String(req.params.id) },
      data: {
        ...(req.body.name ? { name: req.body.name } : {}),
        ...(req.body.tagline !== undefined ? { tagline: req.body.tagline } : {}),
        ...(req.body.description ? { description: req.body.description } : {}),
        ...(req.body.pickupInstructions !== undefined ? { pickupInstructions: req.body.pickupInstructions } : {}),
      },
    });
    if (req.body.fssaiNumber && partner) {
      await prisma.partnerProfile.update({
        where: { id: partner.id },
        data: { fssaiNumber: req.body.fssaiNumber },
      });
    }
    res.json({ success: true, data: updated });
  })
);

// ─── Menu CRUD ───────────────────────────────────────────────────────────────

partnerRouter.post(
  '/menu',
  validateBody(menuItemCreateSchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const targetKitchenId = req.body.kitchenId ?? partner?.kitchens[0]?.id;
    if (!targetKitchenId) throw Errors.badRequest('No kitchen linked to this partner account');
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === targetKitchenId)) {
      throw Errors.forbidden('Cannot modify menu for another partner kitchen');
    }

    const item = await prisma.menuItem.create({
      data: {
        kitchenId: targetKitchenId,
        slotId: req.body.slotId ?? null,
        name: req.body.name,
        description: req.body.description,
        ingredients: req.body.ingredients ?? null,
        allergens: req.body.allergens,
        dietType: req.body.dietType,
        pricePaise: req.body.pricePaise,
        isSundaySpecial: req.body.isSundaySpecial,
        isAvailable: req.body.isAvailable,
        imageUrl: req.body.imageUrl ?? '/images/north-tiffin.jpg',
      },
    });
    res.status(201).json({ success: true, data: item });
  })
);

partnerRouter.patch(
  '/menu/:id',
  validateBody(menuItemUpdateSchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const existing = await prisma.menuItem.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw Errors.notFound('Menu item not found');
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === existing.kitchenId)) {
      throw Errors.forbidden('Not authorized to edit this dish');
    }
    const updated = await prisma.menuItem.update({
      where: { id: existing.id },
      data: req.body,
    });
    res.json({ success: true, data: updated });
  })
);

partnerRouter.delete(
  '/menu/:id',
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const existing = await prisma.menuItem.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw Errors.notFound('Menu item not found');
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === existing.kitchenId)) {
      throw Errors.forbidden('Not authorized to delete this dish');
    }
    await prisma.menuItem.delete({ where: { id: existing.id } });
    res.json({ success: true, data: { deleted: true } });
  })
);

// ─── Orders: Prep Status + Single-Use OTP Verification & Immutable Ledger ────

partnerRouter.patch(
  '/orders/:id/status',
  validateBody(orderStatusSchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const order = await prisma.mealOrder.findUnique({
      where: { id: String(req.params.id) },
      include: {
        customer: { select: { id: true, fullName: true, phone: true, whatsappOptIn: true } },
        kitchen: { include: { partnerProfile: { select: { userId: true } } } },
        slot: true,
      },
    });
    if (!order) throw Errors.notFound('Order not found');
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === order.kitchenId)) {
      throw Errors.forbidden('Not authorized to update this order');
    }

    const updated = await prisma.mealOrder.update({
      where: { id: order.id },
      data: {
        prepStatus: req.body.prepStatus,
        ...(req.body.prepStatus === 'READY_FOR_PICKUP' ? { markedReadyAt: new Date() } : {}),
      },
    });

    const isReady = req.body.prepStatus === 'READY_FOR_PICKUP';

    await syncOrderCalendarEvents({
      mealOrderId: order.id,
      customerId: order.customerId,
      partnerUserId: order.kitchen.partnerProfile.userId,
      kitchenId: order.kitchenId,
      kitchenName: order.kitchen.name,
      customerName: order.customer.fullName,
      subscriptionId: order.subscriptionId,
      itemTitle: order.itemTitle,
      serviceDate: order.serviceDate,
      startTime: order.slot.pickupWindowStart,
      endTime: order.slot.pickupWindowEnd,
      eventType: isReady ? 'MEAL_READY' : 'MEAL_PICKUP',
      status: req.body.prepStatus,
    });

    if (isReady) {
      const msg = `Aapka khana ready ho gaya hai. ${order.kitchen.name} ne pickup ke liye inform kiya hai (${order.itemTitle}).`;
      await prisma.notification.create({
        data: {
          userId: order.customerId,
          type: 'MEAL_READY',
          title: `${order.kitchen.name}: Khana Ready`,
          body: msg,
          dataJson: { mealOrderId: order.id, orderCode: order.orderCode },
        },
      });
      if (order.customer.whatsappOptIn) {
        sendTransactionalWhatsAppNotification({
          userId: order.customerId,
          triggerEvent: "MEAL_READY",
          parameters: [order.itemTitle, order.kitchen.name, order.slot.pickupWindowEnd],
          fallbackBody: msg,
        }).catch(() => undefined);
      }
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'PARTNER_ORDER_STATUS_UPDATED',
      entityType: 'MealOrder',
      entityId: order.id,
      meta: { prepStatus: req.body.prepStatus },
    });

    res.json({ success: true, data: updated });
  })
);

partnerRouter.post(
  '/orders/:id/verify-pickup',
  validateBody(verifyPickupSchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const order = await prisma.mealOrder.findUnique({
      where: { id: String(req.params.id) },
      include: {
        pickupToken: true,
        customer: { select: { id: true, fullName: true } },
        kitchen: { include: { partnerProfile: { select: { id: true, userId: true, commissionOverrideBps: true } } } },
        slot: true,
      },
    });
    if (!order) throw Errors.notFound('Order not found');
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === order.kitchenId)) {
      throw Errors.forbidden('Not authorized to verify this pickup');
    }
    if (order.pickupStatus === 'PICKED_UP') {
      throw Errors.badRequest('Order has already been picked up');
    }
    if (!order.pickupToken) {
      throw Errors.badRequest('No pickup token generated for this order');
    }
    if (order.pickupToken.usedAt) {
      throw Errors.badRequest('Pickup token already consumed');
    }
    if (order.pickupToken.attempts >= order.pickupToken.maxAttempts) {
      throw Errors.badRequest('Maximum OTP attempts reached. Contact support.');
    }

    const expectedHash = order.pickupToken.otpHash;
    const providedHash = sha256(req.body.otp);
    if (!timingSafeEqualHex(expectedHash, providedHash)) {
      await prisma.pickupToken.update({
        where: { id: order.pickupToken.id },
        data: { attempts: { increment: 1 } },
      });
      throw Errors.badRequest('Invalid pickup OTP. Please verify the 6-digit code with the customer.');
    }

    const commissionBps =
      order.kitchen.commissionBps ??
      order.kitchen.partnerProfile.commissionOverrideBps ??
      BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS;
    const commissionPaise = calculateCommissionPaise(order.pricePaise, commissionBps);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.pickupToken.update({
        where: { id: order.pickupToken!.id },
        data: { usedAt: new Date(), attempts: { increment: 1 } },
      });
      const o = await tx.mealOrder.update({
        where: { id: order.id },
        data: { pickupStatus: 'PICKED_UP', pickedUpAt: new Date() },
      });

      // Record immutable double-entry partner ledger rows
      await tx.partnerLedgerEntry.createMany({
        skipDuplicates: true,
        data: [
          {
            partnerProfileId: order.kitchen.partnerProfile.id,
            kitchenId: order.kitchenId,
            type: 'SALE_CREDIT',
            amountPaise: order.pricePaise,
            description: `Pickup completed: ${order.orderCode} (${order.itemTitle})`,
            referenceType: 'MealOrder',
            referenceId: order.id,
          },
          {
            partnerProfileId: order.kitchen.partnerProfile.id,
            kitchenId: order.kitchenId,
            type: 'COMMISSION_DEBIT',
            amountPaise: commissionPaise,
            description: `Platform commission (${(commissionBps / 100).toFixed(1)}%): ${order.orderCode}`,
            referenceType: 'MealOrder',
            referenceId: order.id,
          },
        ],
      });

      await tx.notification.create({
        data: {
          userId: order.customerId,
          type: 'ORDER_PICKED_UP',
          title: `Pickup Confirmed: ${order.itemTitle}`,
          body: `Thank you for picking up your meal from ${order.kitchen.name}! Enjoy your ghar jaisa khana.`,
          dataJson: { mealOrderId: order.id },
        },
      });

      return o;
    });

    await syncOrderCalendarEvents({
      mealOrderId: order.id,
      customerId: order.customerId,
      partnerUserId: order.kitchen.partnerProfile.userId,
      kitchenId: order.kitchenId,
      kitchenName: order.kitchen.name,
      customerName: order.customer.fullName,
      subscriptionId: order.subscriptionId,
      itemTitle: order.itemTitle,
      serviceDate: order.serviceDate,
      startTime: order.slot.pickupWindowStart,
      endTime: order.slot.pickupWindowEnd,
      eventType: 'MEAL_COMPLETED',
      status: 'PICKED_UP',
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'PICKUP_OTP_VERIFIED',
      entityType: 'MealOrder',
      entityId: order.id,
      meta: { pricePaise: order.pricePaise, commissionPaise },
    });

    res.json({ success: true, data: updated });
  })
);

// ─── Daily Capacity Controls ─────────────────────────────────────────────────

partnerRouter.patch(
  '/capacities',
  validateBody(capacitySchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === req.body.kitchenId)) {
      throw Errors.forbidden('Not authorized to edit capacity for this kitchen');
    }
    const svcDate = new Date(`${req.body.serviceDate}T00:00:00.000Z`);
    const cap = await prisma.dailyCapacity.upsert({
      where: {
        kitchenId_slotId_serviceDate: {
          kitchenId: req.body.kitchenId,
          slotId: req.body.slotId,
          serviceDate: svcDate,
        },
      },
      create: {
        kitchenId: req.body.kitchenId,
        slotId: req.body.slotId,
        serviceDate: svcDate,
        totalQty: req.body.totalQty,
        isOpen: req.body.isOpen,
      },
      update: {
        totalQty: req.body.totalQty,
        isOpen: req.body.isOpen,
      },
    });
    res.json({ success: true, data: cap });
  })
);

// ─── KYC Submission (documents + masked bank details) ───────────────────────

partnerRouter.post(
  '/kyc/documents',
  validateBody(kycSubmitSchema),
  asyncHandler(async (req, res) => {
    const partner = await prisma.partnerProfile.findUnique({ where: { userId: req.user!.id } });
    if (!partner) throw Errors.notFound('Partner profile not found');
    if (partner.kycStatus === 'APPROVED') {
      throw Errors.conflict('KYC is already approved. Contact support to update details.');
    }

    const ifsc = req.body.bankIfsc.toUpperCase();
    const masked = maskAccountNumber(req.body.bankAccountNumber);
    const last4 = req.body.bankAccountNumber.slice(-4);

    const docs = await prisma.$transaction(async (tx) => {
      await tx.partnerProfile.update({
        where: { id: partner.id },
        data: {
          fssaiNumber: req.body.fssaiNumber,
          bankAccountHolder: req.body.bankAccountHolder,
          bankAccountMasked: masked,
          bankAccountLast4: last4,
          bankIfsc: ifsc,
          bankName: req.body.bankName ?? null,
          bankVerified: false,
          kycStatus: 'PENDING',
        },
      });

      // Reset any previously reviewed docs so the review queue shows the new set
      await tx.partnerDocument.deleteMany({ where: { partnerProfileId: partner.id } });

      return tx.partnerDocument.createManyAndReturn({
        data: (req.body.documents as KycDocumentInput[]).map((d) => ({
          partnerProfileId: partner.id,
          type: d.type,
          fileName: d.fileName,
          fileUrl: d.fileUrl,
          mimeType: d.mimeType,
          status: 'PENDING' as const,
        })),
      });
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'PARTNER_KYC_SUBMITTED',
      entityType: 'PartnerProfile',
      entityId: partner.id,
      meta: {
        documentCount: docs.length,
        documentTypes: (req.body.documents as KycDocumentInput[]).map((d) => d.type),
        bankAccountMasked: masked,
      },
    });

    res.status(201).json({
      success: true,
      data: { kycStatus: 'PENDING', documents: docs.length },
    });
  })
);

partnerRouter.get(
  '/kyc/documents',
  asyncHandler(async (req, res) => {
    const partner = await prisma.partnerProfile.findUnique({
      where: { userId: req.user!.id },
      include: { documents: { orderBy: { createdAt: 'desc' } } },
    });
    if (!partner) throw Errors.notFound('Partner profile not found');
    res.json({
      success: true,
      data: {
        kycStatus: partner.kycStatus,
        fssaiNumber: partner.fssaiNumber,
        bankAccountMasked: partner.bankAccountMasked,
        bankIfsc: partner.bankIfsc,
        bankVerified: partner.bankVerified,
        documents: partner.documents,
      },
    });
  })
);

// ─── Kitchen Video / Photo Media Upload (3D Pipeline Prep) ───────────────────

partnerRouter.post(
  '/media',
  validateBody(mediaUploadSchema),
  asyncHandler(async (req, res) => {
    const partner = await getPartnerScope(req.user!.id, req.user!.role);
    const targetKitchenId = req.body.kitchenId ?? partner?.kitchens[0]?.id;
    if (!targetKitchenId) throw Errors.badRequest('No kitchen linked to this account');
    if (req.user!.role !== 'ADMIN' && !partner?.kitchens.some((k) => k.id === targetKitchenId)) {
      throw Errors.forbidden('Not authorized to upload media for this kitchen');
    }

    const allowedPrefixes = ['image/', 'video/', 'model/'];
    if (!allowedPrefixes.some((p) => req.body.mimeType.startsWith(p))) {
      throw Errors.badRequest('Only image, video, or 3D model MIME types are permitted');
    }

    const safeFileName = `${Date.now()}-${path.basename(req.body.fileName).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    let storedUrl = `/uploads/${safeFileName}`;

    if (req.body.dataBase64) {
      const uploadDir = path.resolve(env.UPLOAD_DIR);
      await fs.mkdir(uploadDir, { recursive: true });
      const buf = Buffer.from(req.body.dataBase64, 'base64');
      await fs.writeFile(path.join(uploadDir, safeFileName), buf);
    } else {
      storedUrl = `pending-upload://${safeFileName}`;
    }

    const media = await prisma.kitchenMedia.create({
      data: {
        kitchenId: targetKitchenId,
        type: req.body.type,
        title: req.body.title,
        fileUrl: storedUrl,
        mimeType: req.body.mimeType,
        fileSizeBytes: req.body.fileSizeBytes,
        processingStatus: req.body.type === 'VIDEO' ? 'AWAITING_GPU_PIPELINE' : 'STORED',
        metaJson: {
          originalFileName: req.body.fileName,
          notes: req.body.notes ?? null,
          pipeline: req.body.type === 'VIDEO' ? 'vid2scene / Gaussian Splatting (requires CUDA GPU)' : 'direct',
        },
      },
    });

    res.status(201).json({ success: true, data: media });
  })
);
