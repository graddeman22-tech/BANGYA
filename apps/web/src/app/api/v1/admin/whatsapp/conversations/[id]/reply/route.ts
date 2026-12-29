import { z } from 'zod';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { Errors } from '@/server/errors';
import { sendAndRecordOutboundMessage } from '@/server/whatsapp/service';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const replySchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const user = await requireAdmin();
    const { id } = await params;
    const { body } = await parseJsonBody(request, replySchema);

    const conv = await prisma.whatsAppConversation.findUnique({ where: { id } });
    if (!conv) throw Errors.notFound('Conversation not found');

    const sent = await sendAndRecordOutboundMessage({
      conversation: conv,
      body,
      senderAdminId: user.id,
      aiGenerated: false,
      intentDetected: 'HUMAN_ADMIN_REPLY',
    });
    return ok(sent);
  });
}
