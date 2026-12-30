import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';
import {
  getAiCompanionBootstrap,
  processAiCompanionUtterance,
  resolvePendingAiAction,
} from './ai.service.js';

export const aiRouter = Router();

// Every BANGYA AI endpoint strictly requires authentication!
aiRouter.use(requireAuth);

const messageSchema = z.object({
  text: z.string().trim().min(1, 'Say or type a message').max(1000),
  channel: z.enum(['VOICE', 'TEXT']).default('VOICE'),
  conversationId: z.string().uuid().optional(),
});

const memorySchema = z.object({
  key: z
    .string()
    .trim()
    .min(2)
    .max(60)
    .regex(/^[a-z0-9_]+$/, 'Key must be lowercase letters, numbers, or underscores'),
  label: z.string().trim().min(2).max(80),
  value: z.string().trim().min(1).max(300),
  category: z.enum(['PREFERENCE', 'TIMING', 'KITCHEN', 'DIET', 'NOTIFICATION']).default('PREFERENCE'),
});

const memoryUpdateSchema = z.object({
  label: z.string().trim().min(2).max(80).optional(),
  value: z.string().trim().min(1).max(300).optional(),
  category: z.enum(['PREFERENCE', 'TIMING', 'KITCHEN', 'DIET', 'NOTIFICATION']).optional(),
});

const confirmSchema = z.object({
  decision: z.enum(['CONFIRM', 'CANCEL']),
});

aiRouter.get(
  '/context',
  asyncHandler(async (req, res) => {
    const data = await getAiCompanionBootstrap(req.user!);
    res.json({ success: true, data });
  })
);

aiRouter.post(
  '/message',
  validateBody(messageSchema),
  asyncHandler(async (req, res) => {
    const result = await processAiCompanionUtterance(req.user!, req.body);
    res.json({ success: true, data: result });
  })
);

aiRouter.post(
  '/actions/:id/confirm',
  validateBody(confirmSchema),
  asyncHandler(async (req, res) => {
    const result = await resolvePendingAiAction(
      req.user!,
      String(req.params.id),
      req.body.decision
    );
    res.json({ success: true, data: result });
  })
);

// ─────────── Strictly User-Scoped Personal Memory CRUD ───────────

aiRouter.get(
  '/memories',
  asyncHandler(async (req, res) => {
    const memories = await prisma.aiMemory.findMany({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: memories });
  })
);

aiRouter.post(
  '/memories',
  validateBody(memorySchema),
  asyncHandler(async (req, res) => {
    const { key, label, value, category } = req.body as z.infer<typeof memorySchema>;
    const mem = await prisma.aiMemory.upsert({
      where: { userId_key: { userId: req.user!.id, key } },
      update: { label, value, category, source: 'USER' },
      create: { userId: req.user!.id, key, label, value, category, source: 'USER' },
    });
    res.status(201).json({ success: true, data: mem });
  })
);

aiRouter.patch(
  '/memories/:id',
  validateBody(memoryUpdateSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.aiMemory.findUnique({ where: { id: String(req.params.id) } });
    if (!existing || existing.userId !== req.user!.id) {
      throw Errors.notFound('Memory entry not found');
    }
    const updated = await prisma.aiMemory.update({
      where: { id: existing.id },
      data: req.body,
    });
    res.json({ success: true, data: updated });
  })
);

aiRouter.delete(
  '/memories/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.aiMemory.findUnique({ where: { id: String(req.params.id) } });
    if (!existing || existing.userId !== req.user!.id) {
      throw Errors.notFound('Memory entry not found');
    }
    await prisma.aiMemory.delete({ where: { id: existing.id } });
    res.json({ success: true, data: { deleted: true } });
  })
);

aiRouter.delete(
  '/conversation',
  asyncHandler(async (req, res) => {
    await prisma.aiConversation.updateMany({
      where: { userId: req.user!.id, isActive: true },
      data: { isActive: false },
    });
    res.json({ success: true, data: { cleared: true } });
  })
);
