import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { recordAuditLog } from '@/server/audit';
import { clientIp, guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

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

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const faqs = await prisma.whatsAppFaq.findMany({
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    });
    return ok(faqs);
  });
}

export async function POST(request: Request) {
  return guard(async () => {
    const user = await requireAdmin();
    const body = await parseJsonBody(request, faqSchema);
    const faq = await prisma.whatsAppFaq.create({ data: body });
    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'WHATSAPP_FAQ_CREATED',
      entityType: 'WhatsAppFaq',
      entityId: faq.id,
      ipAddress: clientIp(request),
    });
    return ok(faq, 201);
  });
}
