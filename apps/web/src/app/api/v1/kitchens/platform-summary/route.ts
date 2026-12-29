import { BANGYA_CONSTANTS } from '@bangya/shared';
import { prisma } from '@/server/prisma';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

/**
 * Public platform overview metrics powered by live PostgreSQL rows.
 */
export async function GET() {
  return guard(async () => {
    const [approvedKitchens, verifiedPartners, activeMealSlots, sundaySpecialCount] =
      await Promise.all([
        prisma.kitchen.count({ where: { status: 'APPROVED' } }),
        prisma.partnerProfile.count({ where: { kycStatus: 'APPROVED' } }),
        prisma.mealSlot.count({ where: { isActive: true, kitchen: { status: 'APPROVED' } } }),
        prisma.menuItem.count({
          where: { isSundaySpecial: true, isAvailable: true, kitchen: { status: 'APPROVED' } },
        }),
      ]);

    const radiusSetting = await prisma.platformSetting.findUnique({
      where: { key: 'max_discovery_radius_meters' },
    });
    const maxRadiusMeters =
      typeof radiusSetting?.valueJson === 'number'
        ? radiusSetting.valueJson
        : BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS;

    return ok({
      approvedKitchens,
      verifiedPartners,
      activeMealSlots,
      sundaySpecialCount,
      maxRadiusMeters,
      deliveryFeePaise: 0,
      pilotLocality: BANGYA_CONSTANTS.PILOT_LOCALITY,
    });
  });
}
