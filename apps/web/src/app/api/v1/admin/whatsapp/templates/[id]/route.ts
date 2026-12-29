import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const templateUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .regex(/^[a-z0-9_]+$/, 'Template name must be lowercase alphanumeric with underscores')
    .optional(),
  category: z.enum(['UTILITY', 'AUTHENTICATION', 'MARKETING']).optional(),
  language: z.string().trim().min(2).max(10).optional(),
  bodyText: z.string().trim().min(5).max(1024).optional(),
  metaStatus: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED']).optional(),
  triggerEvent: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    await requireAdmin();
    const { id } = await params;
    const body = await parseJsonBody(request, templateUpdateSchema);
    const template = await prisma.whatsAppTemplate.update({ where: { id }, data: body });
    return ok(template);
  });
}
