import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { recordAuditLog } from '@/server/audit';
import { clientIp, guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const takeoverSchema = z.object({
  mode: z.enum(['AI_ACTIVE', 'HUMAN_HANDOVER', 'PAUSED']),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireAdmin();
    const { id } = await params;
    const { mode } = await parseJsonBody(request, takeoverSchema);

    const updated = await prisma.whatsAppConversation.update({
      where: { id },
      data: { mode, assignedAdminId: mode === 'HUMAN_HANDOVER' ? user.id : null },
    });

    await recordAuditLog({
      actorId: user.id,
      actorRole: user.role,
      action: 'WHATSAPP_CONVERSATION_MODE_CHANGED',
      entityType: 'WhatsAppConversation',
      entityId: id,
      meta: { mode },
      ipAddress: clientIp(request),
    });

    return ok(updated);
  });
}
