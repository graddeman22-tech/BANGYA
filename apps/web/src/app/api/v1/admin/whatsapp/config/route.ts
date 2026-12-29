import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { recordAuditLog } from '@/server/audit';
import { getOrCreateBotConfig } from '@/server/whatsapp/service';
import { clientIp, guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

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

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const config = await getOrCreateBotConfig();
    return ok(config);
  });
}

export async function PATCH(request: Request) {
  return guard(async () => {
    const user = await requireAdmin();
    const body = await parseJsonBody(request, updateConfigSchema);

    await getOrCreateBotConfig();
    const updated = await prisma.whatsAppBotConfig.update({
      where: { id: 'default' },
      data: body,
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'WHATSAPP_CONFIG_UPDATED',
      entityType: 'WhatsAppBotConfig',
      entityId: 'default',
      meta: body,
      ipAddress: clientIp(request),
    });

    return ok(updated);
  });
}
