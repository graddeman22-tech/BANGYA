import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/prisma.js';
import { getPublicBusinessConfig } from '../../config/business.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { phoneRegex } from '@bangya/shared';

export const publicRouter = Router();

const contactSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email').optional().or(z.literal('')),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number (e.g. 8953148406 or +918953148406)'),
  subject: z.string().trim().min(3, 'Enter a subject').max(150),
  message: z.string().trim().min(10, 'Please share at least 10 characters').max(2000),
});

/**
 * Centralized public business, founder, contact & WhatsApp click-to-chat metadata.
 * Frontend reads this instead of hardcoding contact numbers in multiple files.
 */
publicRouter.get('/config', (_req, res) => {
  res.json({
    success: true,
    data: getPublicBusinessConfig(),
  });
});

publicRouter.post(
  '/contact',
  validateBody(contactSchema),
  asyncHandler(async (req, res) => {
    const { fullName, email, phone, subject, message } = req.body as z.infer<typeof contactSchema>;
    const saved = await prisma.contactSubmission.create({
      data: {
        fullName,
        email: email || null,
        phone,
        subject,
        message,
        status: 'OPEN',
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: saved.id,
        status: saved.status,
        message: 'Thank you for contacting BANGYA. Our team has received your inquiry.',
      },
    });
  })
);

publicRouter.get(
  '/admin/contact-submissions',
  requireAuth,
  requireRole('ADMIN', 'SUPER_ADMIN'),
  asyncHandler(async (_req, res) => {
    const rows = await prisma.contactSubmission.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: rows });
  })
);
