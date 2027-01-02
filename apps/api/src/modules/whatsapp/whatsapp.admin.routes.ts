import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { getPublicBusinessConfig } from '../../config/business.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import { recordAuditLog } from '../../utils/audit.js';
import { isWhatsAppCloudConfigured } from '../../providers/whatsapp.js';
import {
  getOrCreateBotConfig,
  processInboundWhatsAppMessage,
  sendAndRecordOutboundMessage,
} from './whatsapp.service.js';

export const whatsappAdminRouter = Router();

whatsappAdminRouter.use(requireAuth, requireRole('ADMIN', 'SUPER_ADMIN'));

const updateConfigSchema = z.object({
  botEnabled: z.boolean().optional(),
  aiEnabled: z.boolean().optional(),
  aiProvider: z.enum(['grounded', 'gemini', 'openai']).optional(),
  welcomeMessageEn: z.string().min(5).max(1500).optional(),
  welcomeMessageHi: z.string().min(5).max(1500).optional(),
  fallbackMessageEn: z.string().min(5).max(1500).optional(),
  fallbackMessageHi: z.string().min(5).max(1500).optional(),
  humanHandoverMessageEn: z.string().min(5).max(1500).optional(),
  humanHandoverMessageHi: z.string().min(5).max(1500).optional(),
  businessHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  businessHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  autoNotifyOrderConfirm: z.boolean().optional(),
  autoNotifyMealReady: z.boolean().optional(),
  autoNotifyPayment: z.boolean().optional(),
  autoNotifyRenewal: z.boolean().optional(),
});

const faqSchema = z.object({
  questionEn: z.string().trim().min(3).max(300),
  questionHi: z.string().trim().max(300).optional().nullable(),
  answerEn: z.string().trim().min(3).max(1500),
  answerHi: z.string().trim().max(1500).optional().nullable(),
  keywords: z.array(z.string().trim().min(1)).default([]),
  category: z.string().trim().min(2).max(50).default('GENERAL'),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

const templateSchema = z.object({
  name: z.string().trim().regex(/^[a-z0-9_]+$/, 'Template name must be lowercase alphanumeric with underscores'),
  category: z.enum(['UTILITY', 'AUTHENTICATION', 'MARKETING']).default('UTILITY'),
  language: z.string().trim().min(2).max(10).default('en'),
  bodyText: z.string().trim().min(5).max(1024),
  metaStatus: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED']).optional(),
  triggerEvent: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

const takeoverSchema = z.object({
  mode: z.enum(['AI_ACTIVE', 'HUMAN_HANDOVER', 'PAUSED']),
});

const replySchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

const simulateSchema = z.object({
  waId: z.string().trim().min(10).max(20),
  profileName: z.string().trim().max(80).optional(),
  messageType: z.enum(['TEXT', 'LOCATION']).default('TEXT'),
  text: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

whatsappAdminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const config = await getOrCreateBotConfig();
    const business = getPublicBusinessConfig();
    const [
      totalConversations,
      automatedResponses,
      pendingHandovers,
      failedDeliveries,
      inboundCount,
      faqCount,
      contactSubmissionsOpen,
    ] = await Promise.all([
      prisma.whatsAppConversation.count(),
      prisma.whatsAppMessage.count({ where: { direction: 'OUTBOUND', aiGenerated: true } }),
      prisma.whatsAppConversation.count({ where: { mode: 'HUMAN_HANDOVER' } }),
      prisma.whatsAppMessage.count({ where: { deliveryStatus: 'FAILED' } }),
      prisma.whatsAppMessage.count({ where: { direction: 'INBOUND' } }),
      prisma.whatsAppFaq.count({ where: { isActive: true } }),
      prisma.contactSubmission.count({ where: { status: 'OPEN' } }),
    ]);

    res.json({
      success: true,
      data: {
        connectionStatus: isWhatsAppCloudConfigured() ? 'CONNECTED' : 'NOT_CONFIGURED',
        apiVersion: env.WHATSAPP_API_VERSION,
        botEnabled: config.botEnabled,
        aiEnabled: config.aiEnabled,
        aiProvider: config.aiProvider,
        externalKeysPresent: {
          whatsappAccessToken: Boolean(env.WHATSAPP_ACCESS_TOKEN),
          whatsappPhoneNumberId: Boolean(env.WHATSAPP_PHONE_NUMBER_ID),
          whatsappAppSecret: Boolean(env.WHATSAPP_APP_SECRET),
          geminiApiKey: Boolean(env.GEMINI_API_KEY),
          openaiApiKey: Boolean(env.OPENAI_API_KEY),
        },
        businessNumberCheckNote: business.whatsapp.businessNumberCheckNote,
        metrics: {
          totalConversations,
          automatedResponses,
          pendingHandovers,
          failedDeliveries,
          inboundCount,
          faqCount,
          contactSubmissionsOpen,
        },
      },
    });
  })
);

whatsappAdminRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const config = await getOrCreateBotConfig();
    res.json({ success: true, data: config });
  })
);

whatsappAdminRouter.patch(
  '/config',
  validateBody(updateConfigSchema),
  asyncHandler(async (req, res) => {
    await getOrCreateBotConfig();
    const updated = await prisma.whatsAppBotConfig.update({
      where: { id: 'default' },
      data: req.body,
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'WHATSAPP_CONFIG_UPDATED',
      entityType: 'WhatsAppBotConfig',
      entityId: 'default',
      meta: req.body,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: updated });
  })
);

whatsappAdminRouter.get(
  '/faqs',
  asyncHandler(async (_req, res) => {
    const faqs = await prisma.whatsAppFaq.findMany({ orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }] });
    res.json({ success: true, data: faqs });
  })
);

whatsappAdminRouter.post(
  '/faqs',
  validateBody(faqSchema),
  asyncHandler(async (req, res) => {
    const faq = await prisma.whatsAppFaq.create({ data: req.body });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'WHATSAPP_FAQ_CREATED',
      entityType: 'WhatsAppFaq',
      entityId: faq.id,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: faq });
  })
);

whatsappAdminRouter.patch(
  '/faqs/:id',
  validateBody(faqSchema.partial()),
  asyncHandler(async (req, res) => {
    const faq = await prisma.whatsAppFaq.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    res.json({ success: true, data: faq });
  })
);

whatsappAdminRouter.delete(
  '/faqs/:id',
  asyncHandler(async (req, res) => {
    await prisma.whatsAppFaq.delete({ where: { id: String(req.params.id) } });
    res.json({ success: true, data: { deleted: true } });
  })
);

whatsappAdminRouter.get(
  '/templates',
  asyncHandler(async (_req, res) => {
    const templates = await prisma.whatsAppTemplate.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ success: true, data: templates });
  })
);

whatsappAdminRouter.post(
  '/templates',
  validateBody(templateSchema),
  asyncHandler(async (req, res) => {
    const tpl = await prisma.whatsAppTemplate.create({ data: req.body });
    res.status(201).json({ success: true, data: tpl });
  })
);

whatsappAdminRouter.patch(
  '/templates/:id',
  validateBody(templateSchema.partial()),
  asyncHandler(async (req, res) => {
    const tpl = await prisma.whatsAppTemplate.update({
      where: { id: String(req.params.id) },
      data: req.body,
    });
    res.json({ success: true, data: tpl });
  })
);

whatsappAdminRouter.get(
  '/conversations',
  asyncHandler(async (req, res) => {
    const modeFilter = typeof req.query.mode === 'string' ? req.query.mode : undefined;
    const conversations = await prisma.whatsAppConversation.findMany({
      where: modeFilter ? { mode: modeFilter as 'AI_ACTIVE' | 'HUMAN_HANDOVER' | 'PAUSED' } : undefined,
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: conversations });
  })
);

whatsappAdminRouter.get(
  '/conversations/:id',
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const conv = await prisma.whatsAppConversation.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, fullName: true, email: true, phone: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!conv) throw Errors.notFound('Conversation not found');
    if (conv.unreadCount > 0) {
      await prisma.whatsAppConversation.update({ where: { id }, data: { unreadCount: 0 } });
    }
    res.json({ success: true, data: conv });
  })
);

whatsappAdminRouter.post(
  '/conversations/:id/takeover',
  validateBody(takeoverSchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const { mode } = req.body as z.infer<typeof takeoverSchema>;
    const updated = await prisma.whatsAppConversation.update({
      where: { id },
      data: { mode, assignedAdminId: mode === 'HUMAN_HANDOVER' ? req.user!.id : null },
    });
    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'WHATSAPP_CONVERSATION_MODE_CHANGED',
      entityType: 'WhatsAppConversation',
      entityId: id,
      meta: { mode },
      ipAddress: req.ip,
    });
    res.json({ success: true, data: updated });
  })
);

whatsappAdminRouter.post(
  '/conversations/:id/reply',
  validateBody(replySchema),
  asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const conv = await prisma.whatsAppConversation.findUnique({ where: { id } });
    if (!conv) throw Errors.notFound('Conversation not found');

    const sent = await sendAndRecordOutboundMessage({
      conversation: conv,
      body: req.body.body,
      senderAdminId: req.user!.id,
      aiGenerated: false,
      intentDetected: 'HUMAN_ADMIN_REPLY',
    });
    res.json({ success: true, data: sent });
  })
);

whatsappAdminRouter.get(
  '/logs',
  asyncHandler(async (_req, res) => {
    const logs = await prisma.whatsAppDeliveryLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: logs });
  })
);

/**
 * Admin-only test harness to exercise real DB-backed WhatsApp AI flows before Meta approval is finalized.
 */
whatsappAdminRouter.post(
  '/simulate-inbound',
  validateBody(simulateSchema),
  asyncHandler(async (req, res) => {
    const result = await processInboundWhatsAppMessage({
      ...req.body,
      isSimulated: true,
    });
    res.json({ success: true, data: result });
  })
);
