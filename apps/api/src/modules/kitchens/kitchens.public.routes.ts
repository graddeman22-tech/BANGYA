import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { BANGYA_CONSTANTS, kitchenDiscoveryQuerySchema } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateQuery } from '../../middleware/validate.js';
import { Errors } from '../../utils/errors.js';

export const publicKitchensRouter = Router();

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
 * Public platform overview metrics powered by live PostgreSQL rows.
 */
publicKitchensRouter.get(
  '/platform-summary',
  asyncHandler(async (_req, res) => {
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

    res.json({
      success: true,
      data: {
        approvedKitchens,
        verifiedPartners,
        activeMealSlots,
        sundaySpecialCount,
        maxRadiusMeters,
        deliveryFeePaise: 0,
        pilotLocality: BANGYA_CONSTANTS.PILOT_LOCALITY,
      },
    });
  })
);

/**
 * Strictly backend-enforced PostGIS 1 KM kitchen discovery endpoint.
 * Clients cannot override max radius beyond 1000 meters.
 */
publicKitchensRouter.get(
  '/discover',
  validateQuery(kitchenDiscoveryQuerySchema),
  asyncHandler(async (req, res) => {
    const { lat, lng, dietType, slotType, search, sundaySpecialOnly } = req.query as unknown as {
      lat: number;
      lng: number;
      dietType?: string;
      slotType?: string;
      search?: string;
      sundaySpecialOnly?: boolean;
    };

    const maxRadiusMeters = BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS; // Non-negotiable 1 KM rule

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
      res.json({
        success: true,
        data: {
          maxRadiusMeters,
          origin: { lat, lng },
          total: 0,
          kitchens: [],
        },
      });
      return;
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

    res.json({
      success: true,
      data: {
        maxRadiusMeters,
        origin: { lat, lng },
        total: kitchens.length,
        kitchens,
      },
    });
  })
);

publicKitchensRouter.get(
  '/:slugOrId',
  asyncHandler(async (req, res) => {
    const key = String(req.params.slugOrId);
    const kitchen = await prisma.kitchen.findFirst({
      where: {
        status: 'APPROVED',
        OR: [{ id: key.match(/^[0-9a-f-]{36}$/i) ? key : undefined }, { slug: key }],
      },
      include: {
        partnerProfile: { select: { bio: true, kycStatus: true, user: { select: { fullName: true } } } },
        mealSlots: { where: { isActive: true }, orderBy: { pricePerMealPaise: 'asc' } },
        menuItems: { where: { isAvailable: true }, orderBy: [{ isSundaySpecial: 'desc' }, { dayOfWeek: 'asc' }] },
        reviews: {
          where: { isHidden: false },
          orderBy: { createdAt: 'desc' },
          take: 10,
          include: { customer: { select: { fullName: true } } },
        },
      },
    });

    if (!kitchen) throw Errors.notFound('Kitchen not found or not currently active');
    res.json({ success: true, data: kitchen });
  })
);
