import { Router } from 'express';
import { z } from 'zod';
import { BANGYA_CONSTANTS } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { Errors } from '../../utils/errors.js';
import { recordAuditLog } from '../../utils/audit.js';
import { generateCode, getWeekBoundsUtc } from '../../utils/calendarSync.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

const userStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED', 'PENDING_VERIFICATION']),
});

const kitchenStatusSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED', 'PENDING_APPROVAL']),
  reason: z.string().max(300).optional(),
  commissionBps: z.number().int().min(0).max(5000).optional(),
});

const ticketUpdateSchema = z.object({
  status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']),
  resolution: z.string().max(1000).optional(),
});

const refundProcessSchema = z.object({
  status: z.enum(['APPROVED', 'PROCESSED', 'REJECTED']),
  reviewedNote: z.string().max(400).optional(),
});

const refundCreateSchema = z.object({
  paymentId: z.string().uuid(),
  mealOrderId: z.string().uuid().optional(),
  amountPaise: z.number().int().min(100),
  reason: z.string().min(10).max(600),
});

const documentVerifySchema = z.object({
  status: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().max(300).optional(),
});

const settingSchema = z.object({
  key: z.string().min(2).max(80),
  valueJson: z.unknown(),
  description: z.string().max(300).optional(),
});

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      customers,
      partners,
      kitchens,
      orders,
      subscriptions,
      payments,
      refunds,
      settlements,
      tickets,
      settings,
      auditLogs,
    ] = await Promise.all([
      prisma.user.findMany({
        where: { role: 'CUSTOMER' },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          whatsappOptIn: true,
          callOptIn: true,
          createdAt: true,
          _count: { select: { mealOrders: true, subscriptions: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.partnerProfile.findMany({
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, status: true } },
          kitchens: {
            select: {
              id: true,
              name: true,
              slug: true,
              locality: true,
              city: true,
              status: true,
              fssaiVerified: true,
              commissionBps: true,
              avgRating: true,
              reviewCount: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.kitchen.count(),
      prisma.mealOrder.findMany({
        include: {
          customer: { select: { fullName: true, email: true } },
          kitchen: { select: { name: true } },
          slot: { select: { type: true, label: true } },
        },
        orderBy: [{ serviceDate: 'desc' }, { createdAt: 'desc' }],
        take: 60,
      }),
      prisma.subscription.findMany({
        include: {
          customer: { select: { fullName: true, email: true } },
          kitchen: { select: { name: true } },
          slot: { select: { label: true, type: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.payment.findMany({
        include: { customer: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.refund.findMany({
        include: { payment: { select: { reference: true, amountPaise: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.settlement.findMany({
        include: { partnerProfile: { select: { user: { select: { fullName: true } }, bankAccountMasked: true } } },
        orderBy: { weekStart: 'desc' },
        take: 40,
      }),
      prisma.supportTicket.findMany({
        include: { user: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.platformSetting.findMany({ orderBy: { key: 'asc' } }),
      prisma.auditLog.findMany({
        include: { actor: { select: { fullName: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    const capturedRevenuePaise = payments
      .filter((p) => p.status === 'CAPTURED')
      .reduce((sum, p) => sum + p.amountPaise, 0);

    const activeSubs = subscriptions.filter((s) => s.status === 'ACTIVE').length;
    const openTickets = tickets.filter((t) => t.status === 'OPEN' || t.status === 'IN_PROGRESS').length;
    const pendingKitchens = partners.reduce(
      (acc, p) => acc + p.kitchens.filter((k) => k.status === 'PENDING_APPROVAL').length,
      0
    );

    res.json({
      success: true,
      data: {
        stats: {
          totalCustomers: customers.length,
          totalPartners: partners.length,
          totalKitchens: kitchens,
          pendingKitchens,
          activeSubscriptions: activeSubs,
          totalOrders: orders.length,
          capturedRevenuePaise,
          openTickets,
          defaultCommissionBps: BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS,
          discoveryRadiusMeters: BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS,
        },
        customers,
        partners,
        orders,
        subscriptions,
        payments,
        refunds,
        settlements,
        tickets,
        settings,
        auditLogs,
      },
    });
  })
);

adminRouter.patch(
  '/users/:id/status',
  validateBody(userStatusSchema),
  asyncHandler(async (req, res) => {
    const user = await prisma.user.update({
      where: { id: String(req.params.id) },
      data: { status: req.body.status },
      select: { id: true, fullName: true, status: true },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_USER_STATUS_CHANGED',
      entityType: 'User',
      entityId: user.id,
      meta: { status: req.body.status },
    });
    res.json({ success: true, data: user });
  })
);

adminRouter.patch(
  '/kitchens/:id/status',
  validateBody(kitchenStatusSchema),
  asyncHandler(async (req, res) => {
    const kitchen = await prisma.kitchen.update({
      where: { id: String(req.params.id) },
      data: {
        status: req.body.status,
        suspensionReason: req.body.status === 'SUSPENDED' || req.body.status === 'REJECTED' ? req.body.reason ?? null : null,
        approvedById: req.body.status === 'APPROVED' ? req.user!.id : undefined,
        approvedAt: req.body.status === 'APPROVED' ? new Date() : undefined,
        ...(req.body.commissionBps !== undefined ? { commissionBps: req.body.commissionBps } : {}),
      },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_KITCHEN_STATUS_CHANGED',
      entityType: 'Kitchen',
      entityId: kitchen.id,
      meta: req.body,
    });
    res.json({ success: true, data: kitchen });
  })
);

adminRouter.patch(
  '/tickets/:id',
  validateBody(ticketUpdateSchema),
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.update({
      where: { id: String(req.params.id) },
      data: {
        status: req.body.status,
        resolution: req.body.resolution ?? undefined,
        assignedToId: req.user!.id,
      },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_TICKET_UPDATED',
      entityType: 'SupportTicket',
      entityId: ticket.id,
      meta: req.body,
    });
    res.json({ success: true, data: ticket });
  })
);

adminRouter.post(
  '/refunds',
  validateBody(refundCreateSchema),
  asyncHandler(async (req, res) => {
    const payment = await prisma.payment.findUnique({
      where: { id: req.body.paymentId },
      include: { refunds: true },
    });
    if (!payment) throw Errors.notFound('Payment not found');
    if (payment.status !== 'CAPTURED') {
      throw Errors.badRequest('Refunds can only be issued against captured payments');
    }

    const blockedPaise = payment.refunds
      .filter((r) => r.status !== 'REJECTED' && r.status !== 'FAILED')
      .reduce((sum, r) => sum + r.amountPaise, 0);
    const refundablePaise = payment.amountPaise - blockedPaise;
    if (req.body.amountPaise > refundablePaise) {
      throw Errors.badRequest(`Only ${refundablePaise} paise remains refundable on this payment`);
    }

    const refund = await prisma.refund.create({
      data: {
        refundRef: generateCode('RFD'),
        paymentId: payment.id,
        mealOrderId: req.body.mealOrderId ?? null,
        amountPaise: req.body.amountPaise,
        reason: req.body.reason,
        status: 'REQUESTED',
        requestedById: req.user!.id,
        reviewedById: req.user!.id,
        reviewedNote: 'Initiated by admin',
      },
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_REFUND_INITIATED',
      entityType: 'Refund',
      entityId: refund.id,
      meta: { paymentId: payment.id, amountPaise: req.body.amountPaise },
    });

    res.status(201).json({ success: true, data: refund });
  })
);

adminRouter.get(
  '/documents',
  asyncHandler(async (_req, res) => {
    const documents = await prisma.partnerDocument.findMany({
      include: {
        partnerProfile: {
          select: {
            id: true,
            kycStatus: true,
            fssaiNumber: true,
            user: { select: { fullName: true, email: true, phone: true } },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
    res.json({ success: true, data: { documents } });
  })
);

adminRouter.patch(
  '/documents/:id/verify',
  validateBody(documentVerifySchema),
  asyncHandler(async (req, res) => {
    const doc = await prisma.partnerDocument.findUnique({
      where: { id: String(req.params.id) },
      include: { partnerProfile: { select: { id: true, userId: true, kycStatus: true } } },
    });
    if (!doc) throw Errors.notFound('Document not found');
    if (doc.status === 'VERIFIED' || doc.status === 'REJECTED') {
      throw Errors.conflict('This document has already been reviewed');
    }

    const isApproval = req.body.status === 'VERIFIED';
    if (!isApproval && !req.body.rejectionReason) {
      throw Errors.badRequest('A rejection reason is required when rejecting a document');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const d = await tx.partnerDocument.update({
        where: { id: doc.id },
        data: {
          status: req.body.status,
          rejectionReason: isApproval ? null : req.body.rejectionReason ?? null,
          reviewedById: req.user!.id,
          reviewedAt: new Date(),
        },
      });

      // KYC flips to APPROVED only when every document is verified
      const remaining = await tx.partnerDocument.count({
        where: { partnerProfileId: doc.partnerProfileId, status: { not: 'VERIFIED' } },
      });
      if (isApproval && remaining === 0 && doc.partnerProfile.kycStatus !== 'APPROVED') {
        await tx.partnerProfile.update({
          where: { id: doc.partnerProfileId },
          data: { kycStatus: 'APPROVED', bankVerified: true },
        });
        await tx.notification.create({
          data: {
            userId: doc.partnerProfile.userId,
            type: 'KYC_APPROVED',
            title: 'KYC Approved',
            body: 'Your KYC is verified. You can now publish kitchens and receive weekly settlements.',
            dataJson: { partnerProfileId: doc.partnerProfileId },
          },
        });
      }

      return d;
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_DOCUMENT_VERIFIED',
      entityType: 'PartnerDocument',
      entityId: doc.id,
      meta: { status: req.body.status, partnerProfileId: doc.partnerProfileId },
    });

    res.json({ success: true, data: updated });
  })
);

adminRouter.post(
  '/refunds/:id/process',
  validateBody(refundProcessSchema),
  asyncHandler(async (req, res) => {
    const refund = await prisma.refund.findUnique({ where: { id: String(req.params.id) } });
    if (!refund) throw Errors.notFound('Refund not found');

    const updated = await prisma.$transaction(async (tx) => {
      const r = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status: req.body.status,
          reviewedById: req.user!.id,
          reviewedNote: req.body.reviewedNote ?? null,
          processedAt: req.body.status === 'PROCESSED' ? new Date() : null,
        },
      });
      if (req.body.status !== 'PROCESSED') return r;

      await tx.payment.update({
        where: { id: refund.paymentId },
        data: { status: 'REFUNDED' },
      });

      // Immutable REFUND_DEBIT row so weekly settlements reflect the refund.
      const payment = await tx.payment.findUnique({
        where: { id: refund.paymentId },
        select: {
          subscription: { select: { kitchen: { select: { id: true, partnerProfileId: true } } } },
          metadataJson: true,
        },
      });
      const kitchenId = payment?.subscription?.kitchen.id ?? null;
      const partnerProfileId = payment?.subscription?.kitchen.partnerProfileId ?? null;
      if (partnerProfileId) {
        await tx.partnerLedgerEntry.create({
          data: {
            partnerProfileId,
            kitchenId,
            type: 'REFUND_DEBIT',
            amountPaise: refund.amountPaise,
            description: `Refund processed: ${refund.refundRef} (${refund.reason})`,
            referenceType: 'Refund',
            referenceId: refund.id,
          },
        });
      }
      return r;
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_REFUND_PROCESSED',
      entityType: 'Refund',
      entityId: refund.id,
      meta: req.body,
    });
    res.json({ success: true, data: updated });
  })
);

adminRouter.post(
  '/settlements/generate',
  asyncHandler(async (req, res) => {
    const { weekStart, weekEnd } = getWeekBoundsUtc();
    const partners = await prisma.partnerProfile.findMany({
      include: {
        ledgerEntries: {
          where: { settlementId: null },
        },
      },
    });

    const created = [];
    for (const p of partners) {
      if (p.ledgerEntries.length === 0) continue;
      let grossSalesPaise = 0;
      let commissionPaise = 0;
      let refundsPaise = 0;
      let adjustmentsPaise = 0;
      for (const e of p.ledgerEntries) {
        if (e.type === 'SALE_CREDIT') grossSalesPaise += e.amountPaise;
        else if (e.type === 'COMMISSION_DEBIT') commissionPaise += e.amountPaise;
        else if (e.type === 'REFUND_DEBIT') refundsPaise += e.amountPaise;
        else if (e.type === 'ADJUSTMENT_CREDIT') adjustmentsPaise += e.amountPaise;
        else if (e.type === 'ADJUSTMENT_DEBIT') adjustmentsPaise -= e.amountPaise;
      }
      const netPayablePaise = Math.max(0, grossSalesPaise - commissionPaise - refundsPaise + adjustmentsPaise);

      const settlement = await prisma.settlement.upsert({
        where: {
          partnerProfileId_weekStart_weekEnd: {
            partnerProfileId: p.id,
            weekStart,
            weekEnd,
          },
        },
        create: {
          settlementRef: generateCode('STL'),
          partnerProfileId: p.id,
          weekStart,
          weekEnd,
          grossSalesPaise,
          commissionPaise,
          refundsPaise,
          adjustmentsPaise,
          netPayablePaise,
          bankAccountMasked: p.bankAccountMasked,
          status: 'DRAFT',
        },
        update: {
          grossSalesPaise: { increment: grossSalesPaise },
          commissionPaise: { increment: commissionPaise },
          refundsPaise: { increment: refundsPaise },
          netPayablePaise: { increment: netPayablePaise },
        },
      });

      await prisma.partnerLedgerEntry.updateMany({
        where: { id: { in: p.ledgerEntries.map((e) => e.id) } },
        data: { settlementId: settlement.id },
      });

      created.push(settlement);
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_SETTLEMENTS_GENERATED',
      entityType: 'Settlement',
      entityId: 'batch',
      meta: { count: created.length, weekStart, weekEnd },
    });

    res.status(201).json({ success: true, data: { generatedCount: created.length, settlements: created } });
  })
);

adminRouter.patch(
  '/settlements/:id/pay',
  asyncHandler(async (req, res) => {
    const payoutRef = String((req.body as { payoutRef?: string })?.payoutRef ?? generateCode('NEFT'));
    const settlement = await prisma.settlement.update({
      where: { id: String(req.params.id) },
      data: { status: 'PAID', paidAt: new Date(), payoutRef },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'ADMIN_SETTLEMENT_MARKED_PAID',
      entityType: 'Settlement',
      entityId: settlement.id,
      meta: { payoutRef, netPayablePaise: settlement.netPayablePaise },
    });
    res.json({ success: true, data: settlement });
  })
);

adminRouter.patch(
  '/settings',
  validateBody(settingSchema),
  asyncHandler(async (req, res) => {
    const setting = await prisma.platformSetting.upsert({
      where: { key: req.body.key },
      create: {
        key: req.body.key,
        valueJson: req.body.valueJson as object,
        description: req.body.description ?? null,
      },
      update: {
        valueJson: req.body.valueJson as object,
        ...(req.body.description !== undefined ? { description: req.body.description } : {}),
      },
    });
    res.json({ success: true, data: setting });
  })
);
