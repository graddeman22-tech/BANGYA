import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const faqUpdateSchema = z.object({
  questionEn: z.string().trim().min(3).max(300).optional(),
  questionHi: z.string().trim().max(300).optional().nullable(),
  answerEn: z.string().trim().min(3).max(1500).optional(),
  answerHi: z.string().trim().max(1500).optional().nullable(),
  keywords: z.array(z.string().trim().min(1)).optional(),
  category: z.string().trim().min(2).max(50).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    await requireAdmin();
    const { id } = await params;
    const body = await parseJsonBody(request, faqUpdateSchema);
    const faq = await prisma.whatsAppFaq.update({ where: { id }, data: body });
    return ok(faq);
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  return guard(async () => {
    await requireAdmin();
    const { id } = await params;
    await prisma.whatsAppFaq.delete({ where: { id } });
    return ok({ deleted: true });
  });
}
