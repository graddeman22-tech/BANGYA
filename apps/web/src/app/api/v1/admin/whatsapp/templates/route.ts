import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const templateSchema = z.object({
  name: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/, 'Template name must be lowercase alphanumeric with underscores'),
  category: z.enum(['UTILITY', 'AUTHENTICATION', 'MARKETING']).default('UTILITY'),
  language: z.string().trim().min(2).max(10).default('en'),
  bodyText: z.string().trim().min(5).max(1024),
  metaStatus: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED']).optional(),
  triggerEvent: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const templates = await prisma.whatsAppTemplate.findMany({ orderBy: { createdAt: 'desc' } });
    return ok(templates);
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    await requireAdmin();
    const body = await parseJsonBody(request, templateSchema);
    const template = await prisma.whatsAppTemplate.create({ data: body });
    return ok(template, 201);
  });
}
