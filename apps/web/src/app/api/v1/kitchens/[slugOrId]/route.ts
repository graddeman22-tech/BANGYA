import { prisma } from '@/server/prisma';
import { Errors } from '@/server/errors';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slugOrId: string }> }
) {
  return guard(async () => {
    const { slugOrId } = await params;
    const kitchen = await prisma.kitchen.findFirst({
      where: {
        status: 'APPROVED',
        OR: [{ id: /^[0-9a-f-]{36}$/i.test(slugOrId) ? slugOrId : undefined }, { slug: slugOrId }],
      },
      include: {
        partnerProfile: {
          select: { bio: true, kycStatus: true, user: { select: { fullName: true } } },
        },
        mealSlots: { where: { isActive: true }, orderBy: { pricePerMealPaise: 'asc' } },
        menuItems: {
          where: { isAvailable: true },
          orderBy: [{ isSundaySpecial: 'desc' }, { dayOfWeek: 'asc' }],
        },
        reviews: {
          where: { isHidden: false },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { customer: { select: { fullName: true } } },
        },
      },
    });

    if (!kitchen) throw Errors.notFound('Kitchen not found or not currently active');
    return ok(kitchen);
  });
}
