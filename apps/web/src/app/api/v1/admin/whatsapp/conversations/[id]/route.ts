import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { Errors } from '@/server/errors';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    await requireAdmin();
    const { id } = await params;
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
    return ok(conv);
  });
}
