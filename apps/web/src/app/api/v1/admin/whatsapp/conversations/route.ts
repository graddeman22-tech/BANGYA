import type { NextRequest } from 'next/server';
import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

const MODES = ['AI_ACTIVE', 'HUMAN_HANDOVER', 'PAUSED'] as const;
type ConversationMode = (typeof MODES)[number];

export async function GET(request: NextRequest) {
  return guard(async () => {
    await requireAdmin();
    const rawMode = request.nextUrl.searchParams.get('mode');
    const mode = rawMode && (MODES as readonly string[]).includes(rawMode)
      ? (rawMode as ConversationMode)
      : undefined;

    const conversations = await prisma.whatsAppConversation.findMany({
      where: mode ? { mode } : undefined,
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return ok(conversations);
  });
}
