import type { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';
import { BANGYA_CONSTANTS, kitchenDiscoveryQuerySchema } from '@bangya/shared';
import { prisma } from '@/server/prisma';
import { Errors } from '@/server/errors';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

interface NearbyKitchenRow {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  coverImageUrl: string | null;
  locality: string;
  city: string;
  lat: number;
  lng: number;
  cuisineTags: string[];
  dietTypes: string[];
  hygieneScore: number | null;
  fssaiVerified: boolean;
  avgRating: number;
  reviewCount: number;
  distanceMeters: number;
}

/**
 * Strictly backend-enforced PostGIS 1 KM kitchen discovery endpoint.
 * Clients cannot override max radius beyond 1000 meters.
 */
export async function GET(request: NextRequest) {
  return guard(async () => {
    const params = new URLSearchParams(request.nextUrl.searchParams);
    const sundayRaw = params.get('sundaySpecialOnly');
    if (sundayRaw !== null) {
      if (sundayRaw === 'true' || sundayRaw === '1') params.set('sundaySpecialOnly', 'true');
      else params.delete('sundaySpecialOnly');
    }

    const parsedQuery = kitchenDiscoveryQuerySchema.safeParse(Object.fromEntries(params));
    if (!parsedQuery.success) {
      throw Errors.badRequest('Invalid query parameters', parsedQuery.error.flatten().fieldErrors);
    }

    const { lat, lng, dietType, slotType, search, sundaySpecialOnly } = parsedQuery.data;
    const maxRadiusMeters = BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS;

    const rows = await prisma.$queryRaw<NearbyKitchenRow[]>(Prisma.sql`
      SELECT
        k.id,
        k.slug,
        k.name,
        k.tagline,
        k.description,
        k."coverImageUrl",
        k.locality,
        k.city,
        k.lat,
        k.lng,
        k."cuisineTags",
        k."dietTypes"::text[] AS "dietTypes",
        k."hygieneScore",
        k."fssaiVerified",
        k."avgRating",
        k."reviewCount",
        ROUND(ST_Distance(
          k.location,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
        ))::int AS "distanceMeters"
      FROM "Kitchen" k
      WHERE k.status = 'APPROVED'
        AND k.location IS NOT NULL
        AND ST_DWithin(
          k.location,
          ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography,
          ${maxRadiusMeters}
        )
      ORDER BY "distanceMeters" ASC
    `);

    const kitchenIds = rows.map((r) => r.id);
    if (kitchenIds.length === 0) {
      return ok({ maxRadiusMeters, origin: { lat, lng }, total: 0, kitchens: [] });
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const [slots, sundayItems, capacities] = await Promise.all([
      prisma.mealSlot.findMany({
        where: { kitchenId: { in: kitchenIds }, isActive: true },
        orderBy: { pricePerMealPaise: 'asc' },
      }),
      prisma.menuItem.findMany({
        where: { kitchenId: { in: kitchenIds }, isSundaySpecial: true, isAvailable: true },
      }),
      prisma.dailyCapacity.findMany({
        where: { kitchenId: { in: kitchenIds }, serviceDate: today, isOpen: true },
      }),
    ]);

    const normalizedSearch = search?.toLowerCase();

    let kitchens = rows.map((row) => {
      const kSlots = slots.filter((s) => s.kitchenId === row.id);
      const kSunday = sundayItems.filter((m) => m.kitchenId === row.id);
      const kCaps = capacities.filter((c) => c.kitchenId === row.id);
      const remainingSeatsToday = kCaps.reduce(
        (sum, c) => sum + Math.max(0, c.totalQty - c.reservedQty),
        0
      );
      const startingMonthlyPaise =
        kSlots.length > 0 ? Math.min(...kSlots.map((s) => s.monthlyPricePaise)) : null;
      const startingFifteenDayPaise =
        kSlots.length > 0 ? Math.min(...kSlots.map((s) => s.fifteenDayPricePaise)) : null;
      const startingMealPaise =
        kSlots.length > 0 ? Math.min(...kSlots.map((s) => s.pricePerMealPaise)) : null;

      return {
        ...row,
        slots: kSlots.map((s) => ({
          id: s.id,
          type: s.type,
          label: s.label,
          pickupWindowStart: s.pickupWindowStart,
          pickupWindowEnd: s.pickupWindowEnd,
          pricePerMealPaise: s.pricePerMealPaise,
          fifteenDayPricePaise: s.fifteenDayPricePaise,
          monthlyPricePaise: s.monthlyPricePaise,
          defaultDailyCapacity: s.defaultDailyCapacity,
        })),
        sundaySpecials: kSunday.map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description,
          pricePaise: item.pricePaise,
          imageUrl: item.imageUrl,
          dietType: item.dietType,
        })),
        remainingSeatsToday,
        startingMealPaise,
        startingFifteenDayPaise,
        startingMonthlyPaise,
      };
    });

    if (dietType) {
      kitchens = kitchens.filter((k) => k.dietTypes.includes(dietType));
    }
    if (slotType) {
      kitchens = kitchens.filter((k) => k.slots.some((s) => s.type === slotType));
    }
    if (sundaySpecialOnly) {
      kitchens = kitchens.filter((k) => k.sundaySpecials.length > 0);
    }
    if (normalizedSearch) {
      kitchens = kitchens.filter(
        (k) =>
          k.name.toLowerCase().includes(normalizedSearch) ||
          k.description.toLowerCase().includes(normalizedSearch) ||
          k.cuisineTags.some((t) => t.toLowerCase().includes(normalizedSearch))
      );
    }

    return ok({ maxRadiusMeters, origin: { lat, lng }, total: kitchens.length, kitchens });
  });
}
