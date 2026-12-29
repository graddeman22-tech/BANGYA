import { prisma } from '@/server/prisma';
import { requireAdmin } from '@/server/auth';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const rows = await prisma.contactSubmission.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return ok(rows);
  });
}
