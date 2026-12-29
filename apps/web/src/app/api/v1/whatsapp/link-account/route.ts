import { prisma } from '@/server/prisma';
import { requireAppUser } from '@/server/auth';
import { Errors } from '@/server/errors';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

/**
 * Allows an authenticated BANGYA user to explicitly link their WhatsApp number.
 */
export async function POST() {
  return guard(async () => {
    const user = await requireAppUser();
    if (!user.phone) {
      throw Errors.badRequest('Add a mobile number to your profile before linking WhatsApp');
    }

    const waId = user.phone.replace(/\D/g, '');
    const normalized = waId.length === 10 ? `91${waId}` : waId;

    const conv = await prisma.whatsAppConversation.upsert({
      where: { waId: normalized },
      update: { userId: user.id, profileName: user.fullName, optedIn: true },
      create: { waId: normalized, userId: user.id, profileName: user.fullName, optedIn: true },
    });

    return ok({ conversationId: conv.id, linkedPhone: user.phone, optedIn: conv.optedIn });
  });
}
