import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, DietType, SlotType, KitchenStatus, KycStatus, UserRole } from '@prisma/client';
import { BANGYA_CONSTANTS, maskAccountNumber } from '@bangya/shared';

const prisma = new PrismaClient();

async function setKitchenLocation(id: string, lat: number, lng: number) {
  await prisma.$executeRaw`
    UPDATE "Kitchen"
    SET location = ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography
    WHERE id = ${id}
  `;
}

async function main() {
  console.log('Seeding BANGYA database...');

  // 1. Platform Settings
  const settings = [
    {
      key: 'max_discovery_radius_meters',
      valueJson: BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS,
      description: 'Maximum customer kitchen discovery radius in meters (strictly 1 KM)',
    },
    {
      key: 'default_commission_bps',
      valueJson: BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS,
      description: 'Default platform commission in basis points (1200 = 12%)',
    },
    {
      key: 'pause_cutoff_hour_ist',
      valueJson: BANGYA_CONSTANTS.PAUSE_CUTOFF_HOUR_IST,
      description: 'Hour (24h IST) on the previous day before which a customer may pause a meal',
    },
    {
      key: 'max_pause_days_per_month',
      valueJson: BANGYA_CONSTANTS.MAX_PAUSE_DAYS_PER_MONTH,
      description: 'Maximum pause/skip days permitted per monthly subscription cycle',
    },
    {
      key: 'weekly_payout_day',
      valueJson: BANGYA_CONSTANTS.WEEKLY_PAYOUT_DAY,
      description: 'Scheduled day of week for verified bank settlement payouts',
    },
  ];

  for (const s of settings) {
    await prisma.platformSetting.upsert({
      where: { key: s.key },
      update: { valueJson: s.valueJson, description: s.description },
      create: s,
    });
  }

  // 2. Demo Users (passwords hashed with bcrypt; clearly documented for local QA)
  const adminHash = await bcrypt.hash('BangyaAdmin#2026', 12);
  const partnerHash = await bcrypt.hash('PartnerPass#2026', 12);
  const customerHash = await bcrypt.hash('CustomerPass#2026', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@bangya.in' },
    update: {},
    create: {
      fullName: 'Ananya Deshmukh (Admin)',
      email: 'admin@bangya.in',
      phone: '+919000000001',
      passwordHash: adminHash,
      role: UserRole.ADMIN,
      emailVerified: true,
      phoneVerified: true,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'aarav.mehta@example.com' },
    update: {},
    create: {
      fullName: 'Aarav Mehta',
      email: 'aarav.mehta@example.com',
      phone: '+919845000101',
      passwordHash: customerHash,
      role: UserRole.CUSTOMER,
      emailVerified: true,
      phoneVerified: true,
      customerProfile: {
        create: {
          dietPref: DietType.VEG,
          addresses: {
            create: {
              label: 'PG Home',
              addressLine: '14th Main Road, Koramangala 4th Block',
              landmark: 'Near Maharaja Signal',
              city: 'Bengaluru',
              pincode: '560034',
              lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
              lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
              isDefault: true,
            },
          },
        },
      },
    },
  });

  // 3. Kitchen Partners & Home Kitchens
  // Origin: Koramangala 4th Block (12.9352, 77.6245)
  const kitchenSeeds = [
    {
      email: 'sunita.rasoi@bangya.in',
      phone: '+919845000201',
      ownerName: 'Sunita Sharma',
      slug: 'sunitas-ghar-rasoi',
      name: "Sunita's Ghar Rasoi",
      tagline: 'Phulkas off the tawa & slow-simmered dals',
      description:
        'A spotless North Indian vegetarian family kitchen run by Sunita ji for over 18 years. Low oil, freshly ground spices, zero soda or preservatives—packed warm for self-pickup.',
      coverImageUrl: '/images/north-tiffin.jpg',
      addressLine: '27, 8th Cross, 4th Block, Koramangala',
      landmark: 'Opposite BDA Complex Park',
      locality: 'Koramangala 4th Block',
      city: 'Bengaluru',
      pincode: '560034',
      lat: 12.9369, // ~260m from origin
      lng: 77.6261,
      cuisineTags: ['North Indian', 'Punjabi Homestyle', 'Low Oil'],
      dietTypes: [DietType.VEG],
      hygieneScore: 4.9,
      fssaiNumber: '21224001001892',
      bankLast4: '4821',
      avgRating: 4.8,
      reviewCount: 64,
      status: KitchenStatus.APPROVED,
      kycStatus: KycStatus.APPROVED,
      slots: [
        {
          type: SlotType.LUNCH,
          label: 'Homestyle Lunch Thali',
          pickupWindowStart: '12:30',
          pickupWindowEnd: '14:15',
          pricePerMealPaise: 11500, // ₹115
          fifteenDayPricePaise: 165000, // ₹1,650
          monthlyPricePaise: 315000, // ₹3,150
          defaultDailyCapacity: 25,
        },
        {
          type: SlotType.DINNER,
          label: 'Light Dinner Dabba',
          pickupWindowStart: '19:30',
          pickupWindowEnd: '21:15',
          pricePerMealPaise: 10500, // ₹105
          fifteenDayPricePaise: 150000,
          monthlyPricePaise: 285000,
          defaultDailyCapacity: 20,
        },
      ],
      items: [
        {
          name: 'Rajma Chawal & 3 Ghee Phulkas',
          description: 'Slow-cooked Kashmiri rajma with jeera pulao, whole-wheat phulkas, kachumber salad, and roasted papad.',
          ingredients: 'Kidney beans, basmati rice, whole wheat atta, cow ghee, tomato, ginger, cumin',
          allergens: ['Gluten', 'Dairy'],
          dietType: DietType.VEG,
          pricePaise: 11500,
          isSundaySpecial: false,
          dayOfWeek: 1,
          imageUrl: '/images/north-tiffin.jpg',
        },
        {
          name: 'Sunday Royal Paneer Dum Biryani',
          description: 'Fragrant saffron basmati layered with marinated malai paneer, fresh mint, caramelized onions, and chilled boondi raita.',
          ingredients: 'Aged basmati, homemade paneer, saffron, mint, yogurt, whole spices',
          allergens: ['Dairy'],
          dietType: DietType.VEG,
          pricePaise: 18500,
          isSundaySpecial: true,
          specialCapacity: 30,
          dayOfWeek: 0,
          imageUrl: '/images/sunday-biryani.jpg',
        },
      ],
    },
    {
      email: 'lakshmi.kitchen@bangya.in',
      phone: '+919845000202',
      ownerName: 'Lakshmi Nair',
      slug: 'ammas-tiffin-verandah',
      name: "Amma's Tiffin Verandah",
      tagline: 'Steamed morning idlis & soulful South Indian meals',
      description:
        'Stone-ground batter fermented naturally overnight, cold-pressed gingelly oil, and garden curry leaves. Ideal for students and early-shift professionals around Koramangala.',
      coverImageUrl: '/images/south-meal.jpg',
      addressLine: '112, 5th Cross, 6th Block, Koramangala',
      landmark: 'Behind Bethany School Lane',
      locality: 'Koramangala 6th Block',
      city: 'Bengaluru',
      pincode: '560095',
      lat: 12.9395, // ~510m from origin
      lng: 77.6219,
      cuisineTags: ['South Indian', 'Udupi', 'Kerala Homestyle'],
      dietTypes: [DietType.VEG, DietType.JAIN],
      hygieneScore: 4.8,
      fssaiNumber: '21224001002411',
      bankLast4: '9042',
      avgRating: 4.9,
      reviewCount: 49,
      status: KitchenStatus.APPROVED,
      kycStatus: KycStatus.APPROVED,
      slots: [
        {
          type: SlotType.BREAKFAST,
          label: 'Morning Tiffin Box',
          pickupWindowStart: '07:45',
          pickupWindowEnd: '09:30',
          pricePerMealPaise: 8500, // ₹85
          fifteenDayPricePaise: 120000,
          monthlyPricePaise: 225000,
          defaultDailyCapacity: 30,
        },
        {
          type: SlotType.LUNCH,
          label: 'Traditional Veg Meals',
          pickupWindowStart: '12:15',
          pickupWindowEnd: '14:00',
          pricePerMealPaise: 11000,
          fifteenDayPricePaise: 157500,
          monthlyPricePaise: 299000,
          defaultDailyCapacity: 22,
        },
      ],
      items: [
        {
          name: 'Soft Idli & Crisp Dosa Combo',
          description: '3 fluffy idlis, 1 golden dosa, vegetable drumstick sambar, fresh coconut chutney, and tomato ginger chutney.',
          ingredients: 'Parboiled rice, urad dal, fenugreek, fresh coconut, vegetables, curry leaves',
          allergens: [],
          dietType: DietType.VEG,
          pricePaise: 8500,
          isSundaySpecial: false,
          dayOfWeek: 2,
          imageUrl: '/images/south-meal.jpg',
        },
        {
          name: 'Sunday Malnad Ghee Roast & Filter Coffee',
          description: 'Hand-ground spice ghee roast paired with mini kesari bath and brass-filter coffee decoction.',
          ingredients: 'Rice, urad dal, clarified butter, roasted dry chillies, coffee beans',
          allergens: ['Dairy'],
          dietType: DietType.VEG,
          pricePaise: 15500,
          isSundaySpecial: true,
          specialCapacity: 20,
          dayOfWeek: 0,
          imageUrl: '/images/south-meal.jpg',
        },
      ],
    },
    {
      email: 'hetal.thali@bangya.in',
      phone: '+919845000203',
      ownerName: 'Hetal Patel',
      slug: 'hetal-bens-kathiyawadi-dabba',
      name: "Hetal Ben's Wholesome Dabba",
      tagline: 'Balanced Gujarati thalis with Jain options daily',
      description:
        'Wholesome, lightly sweet-and-tangy Gujarati home cooking with freshly steamed farsan, ghee phulkas, seasonal dry sabzi, dal, and comforting kadhi.',
      coverImageUrl: '/images/gujarati-meal.jpg',
      addressLine: '44, 17th C Main, 5th Block, Koramangala',
      landmark: 'Near Jyoti Nivas College',
      locality: 'Koramangala 5th Block',
      city: 'Bengaluru',
      pincode: '560095',
      lat: 12.9311, // ~770m from origin
      lng: 77.6191,
      cuisineTags: ['Gujarati', 'Jain Friendly', 'Satvik'],
      dietTypes: [DietType.VEG, DietType.JAIN],
      hygieneScore: 4.9,
      fssaiNumber: '21224001003105',
      bankLast4: '7719',
      avgRating: 4.7,
      reviewCount: 38,
      status: KitchenStatus.APPROVED,
      kycStatus: KycStatus.APPROVED,
      slots: [
        {
          type: SlotType.LUNCH,
          label: 'Full Gujarati Thali',
          pickupWindowStart: '12:30',
          pickupWindowEnd: '14:00',
          pricePerMealPaise: 12000,
          fifteenDayPricePaise: 171000,
          monthlyPricePaise: 325000,
          defaultDailyCapacity: 18,
        },
        {
          type: SlotType.DINNER,
          label: 'Khichdi Kadhi Comfort Dinner',
          pickupWindowStart: '19:30',
          pickupWindowEnd: '21:00',
          pricePerMealPaise: 10000,
          fifteenDayPricePaise: 142500,
          monthlyPricePaise: 270000,
          defaultDailyCapacity: 18,
        },
      ],
      items: [
        {
          name: 'Gujarati Ghar Thali with Dhokla',
          description: 'Moong dal, Gujarati kadhi, crispy bhindi sabzi, 3 ghee phulkas, steamed rice, and fresh kothmir dhokla.',
          ingredients: 'Moong dal, gram flour, okra, whole wheat, yogurt, cow ghee, mustard seeds',
          allergens: ['Gluten', 'Dairy'],
          dietType: DietType.JAIN,
          pricePaise: 12000,
          isSundaySpecial: false,
          dayOfWeek: 3,
          imageUrl: '/images/gujarati-meal.jpg',
        },
      ],
    },
    {
      // Intentionally ~1.7 km away from Koramangala 4th Block to verify strict backend 1 KM filtering!
      email: 'far.kitchen@bangya.in',
      phone: '+919845000204',
      ownerName: 'Rekha Verma',
      slug: 'rekhas-hsr-home-table',
      name: "Rekha's HSR Home Table",
      tagline: 'Fresh homestyle meals for HSR Sector 2',
      description:
        'Approved kitchen outside the 1 KM Koramangala 4th Block radius—should ONLY appear to customers within 1 KM of HSR Sector 2.',
      coverImageUrl: '/images/hero-thali.jpg',
      addressLine: '19th Main Road, HSR Layout Sector 2',
      landmark: 'Near Agara Park',
      locality: 'HSR Layout',
      city: 'Bengaluru',
      pincode: '560102',
      lat: 12.9195, // ~1.75 km south of 12.9352, 77.6245
      lng: 77.6270,
      cuisineTags: ['North Indian', 'Homestyle'],
      dietTypes: [DietType.VEG],
      hygieneScore: 4.7,
      fssaiNumber: '21224001004501',
      bankLast4: '2201',
      avgRating: 4.6,
      reviewCount: 21,
      status: KitchenStatus.APPROVED,
      kycStatus: KycStatus.APPROVED,
      slots: [
        {
          type: SlotType.LUNCH,
          label: 'Home Lunch Box',
          pickupWindowStart: '12:30',
          pickupWindowEnd: '14:00',
          pricePerMealPaise: 11000,
          fifteenDayPricePaise: 155000,
          monthlyPricePaise: 295000,
          defaultDailyCapacity: 20,
        },
      ],
      items: [
        {
          name: 'Paneer Matar & Phulka Thali',
          description: 'Homestyle paneer matar with dal tadka, jeera rice, 3 phulkas, and cucumber raita.',
          ingredients: 'Paneer, green peas, yellow dal, whole wheat, basmati rice, curd',
          allergens: ['Gluten', 'Dairy'],
          dietType: DietType.VEG,
          pricePaise: 11000,
          isSundaySpecial: false,
          dayOfWeek: 4,
          imageUrl: '/images/hero-thali.jpg',
        },
      ],
    },
    {
      // Pending verification kitchen (must NOT appear in public customer discovery!)
      email: 'pending.chef@bangya.in',
      phone: '+919845000205',
      ownerName: 'Kavita Kulkarni',
      slug: 'kavitas-pune-kitchen',
      name: "Kavita's Maharashtrian Rasoi",
      tagline: 'Varhadi dal & fresh jowar bhakri',
      description: 'Application awaiting admin KYC & FSSAI compliance review.',
      coverImageUrl: '/images/hero-thali.jpg',
      addressLine: '3rd Cross, 4th Block, Koramangala',
      landmark: 'Near Sony World Signal',
      locality: 'Koramangala 4th Block',
      city: 'Bengaluru',
      pincode: '560034',
      lat: 12.9358, // Inside 1 KM, but PENDING_APPROVAL
      lng: 77.6251,
      cuisineTags: ['Maharashtrian', 'Homestyle'],
      dietTypes: [DietType.VEG],
      hygieneScore: null,
      fssaiNumber: 'PENDING-CHECK',
      bankLast4: '1104',
      avgRating: 0,
      reviewCount: 0,
      status: KitchenStatus.PENDING_APPROVAL,
      kycStatus: KycStatus.PENDING,
      slots: [],
      items: [],
    },
  ];

  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);

  for (const ks of kitchenSeeds) {
    const user = await prisma.user.upsert({
      where: { email: ks.email },
      update: {},
      create: {
        fullName: ks.ownerName,
        email: ks.email,
        phone: ks.phone,
        passwordHash: partnerHash,
        role: UserRole.PARTNER,
        emailVerified: true,
        phoneVerified: true,
      },
    });

    const partnerProfile = await prisma.partnerProfile.upsert({
      where: { userId: user.id },
      update: { kycStatus: ks.kycStatus },
      create: {
        userId: user.id,
        bio: ks.description,
        kycStatus: ks.kycStatus,
        fssaiNumber: ks.fssaiNumber,
        bankAccountHolder: ks.ownerName,
        bankAccountMasked: maskAccountNumber(`12345678${ks.bankLast4}`),
        bankAccountLast4: ks.bankLast4,
        bankIfsc: 'HDFC0001234',
        bankName: 'HDFC Bank',
        bankVerified: ks.kycStatus === KycStatus.APPROVED,
      },
    });

    const kitchen = await prisma.kitchen.upsert({
      where: { slug: ks.slug },
      update: {
        coverImageUrl: ks.coverImageUrl,
        status: ks.status,
        avgRating: ks.avgRating,
        reviewCount: ks.reviewCount,
      },
      create: {
        partnerProfileId: partnerProfile.id,
        slug: ks.slug,
        name: ks.name,
        tagline: ks.tagline,
        description: ks.description,
        coverImageUrl: ks.coverImageUrl,
        addressLine: ks.addressLine,
        landmark: ks.landmark,
        locality: ks.locality,
        city: ks.city,
        pincode: ks.pincode,
        lat: ks.lat,
        lng: ks.lng,
        cuisineTags: ks.cuisineTags,
        dietTypes: ks.dietTypes,
        operatingHours: { monSat: '07:30 - 21:30', sunday: 'Special Pre-order Only' },
        pickupInstructions: 'Show your BANGYA 6-digit OTP or QR code at the kitchen gate counter.',
        hygieneScore: ks.hygieneScore,
        fssaiVerified: ks.status === KitchenStatus.APPROVED,
        avgRating: ks.avgRating,
        reviewCount: ks.reviewCount,
        status: ks.status,
        approvedById: ks.status === KitchenStatus.APPROVED ? admin.id : null,
        approvedAt: ks.status === KitchenStatus.APPROVED ? new Date() : null,
      },
    });

    await setKitchenLocation(kitchen.id, ks.lat, ks.lng);

    for (const slotSeed of ks.slots) {
      const slot = await prisma.mealSlot.upsert({
        where: { kitchenId_type: { kitchenId: kitchen.id, type: slotSeed.type } },
        update: slotSeed,
        create: { kitchenId: kitchen.id, ...slotSeed },
      });

      // Seed 14 days of DailyCapacity records
      for (let d = 0; d < 14; d++) {
        const serviceDate = new Date(today);
        serviceDate.setUTCDate(today.getUTCDate() + d);
        await prisma.dailyCapacity.upsert({
          where: {
            kitchenId_slotId_serviceDate: {
              kitchenId: kitchen.id,
              slotId: slot.id,
              serviceDate,
            },
          },
          update: {},
          create: {
            kitchenId: kitchen.id,
            slotId: slot.id,
            serviceDate,
            totalQty: slotSeed.defaultDailyCapacity,
            reservedQty: d === 0 ? 4 : Math.min(3, Math.floor(slotSeed.defaultDailyCapacity * 0.15)),
            isOpen: true,
          },
        });
      }
    }

    const existingItemsCount = await prisma.menuItem.count({ where: { kitchenId: kitchen.id } });
    if (existingItemsCount === 0 && ks.items.length > 0) {
      const firstSlot = await prisma.mealSlot.findFirst({ where: { kitchenId: kitchen.id } });
      for (const item of ks.items) {
        await prisma.menuItem.create({
          data: {
            kitchenId: kitchen.id,
            slotId: firstSlot?.id ?? null,
            ...item,
          },
        });
      }
    }
  }

  // 4. WhatsApp Bot Config, Bilingual FAQs & Message Templates
  await prisma.whatsAppBotConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      botEnabled: true,
      aiEnabled: true,
      aiProvider: 'grounded',
      welcomeMessageEn:
        'Namaste! Welcome to BANGYA — Ghar Jaisa Khana, Har Roz.\n\nI am your 24/7 WhatsApp assistant. Ask me in English or Hindi about:\n• Nearby home kitchens within 1 KM (share your location pin!)\n• Live menus, prices & Sunday Specials\n• 15-day & monthly subscriptions\n• Order status (for linked accounts)\n• Complaints, refunds or human support\n\nReply STOP anytime to opt out.',
      welcomeMessageHi:
        'नमस्ते! BANGYA — घर जैसा खाना, हर रोज़ में आपका स्वागत है।\n\nमैं आपका 24/7 WhatsApp सहायक हूँ। आप हिंदी या English में पूछ सकते हैं:\n• 1 KM के अंदर होम किचन (अपनी लोकेशन शेयर करें!)\n• मेन्यू, दाम और संडे स्पेशल\n• 15-दिन और मंथली सब्सक्रिप्शन\n• ऑर्डर स्टेटस (लिंक्ड अकाउंट के लिए)\n• शिकायत, रिफंड या सपोर्ट टीम\n\nकभी भी बंद करने के लिए STOP लिखें।',
      fallbackMessageEn:
        'I only share verified BANGYA information. Share your location pin for 1 KM kitchen discovery, ask about 15-day/monthly plans, or reply "human" to escalate to our support team.',
      fallbackMessageHi:
        'मैं केवल सटीक BANGYA जानकारी ही साझा करता हूँ। 1 KM के अंदर किचन देखने के लिए लोकेशन शेयर करें, प्लान पूछें, या सपोर्ट टीम के लिए "सपोर्ट" लिखें।',
      humanHandoverMessageEn:
        'I have escalated this conversation to our BANGYA support team. Support hours: 08:00 AM – 09:00 PM IST. We will reply here once reviewed. Reply "AI" anytime to resume automated help.',
      humanHandoverMessageHi:
        'मैंने आपकी चैट BANGYA सपोर्ट टीम को भेज दी है। सहायता समय: सुबह 08:00 – रात 09:00 IST। टीम सदस्य यहीं जवाब देंगे। ऑटोमेटेड सहायता के लिए "AI" लिखें।',
    },
  });

  const faqSeeds = [
    {
      questionEn: 'Does BANGYA offer home delivery or delivery fees?',
      questionHi: 'क्या BANGYA होम डिलीवरी करता है या डिलीवरी शुल्क लेता है?',
      answerEn: 'BANGYA is strictly self-pickup within a 1 KM radius. There are NO delivery riders and ₹0 delivery fees, keeping meals hot, fresh, and affordable.',
      answerHi: 'BANGYA पूरी तरह से 1 KM के अंदर सेल्फ-पिकअप सेवा है। कोई डिलीवरी शुल्क नहीं (₹0) है, ताकि खाना ताज़ा और किफायती रहे।',
      keywords: ['delivery', 'fee', 'charge', 'rider', 'pickup', 'डिलीवरी', 'शुल्क', 'चार्ज'],
      category: 'POLICY',
      sortOrder: 1,
    },
    {
      questionEn: 'How do I pick up my daily meal?',
      questionHi: 'मैं अपना रोज़ का खाना कैसे पिकअप करूँ?',
      answerEn: 'Walk to your selected home kitchen during the slot pickup window and show your unique single-use 6-digit OTP or QR code from BANGYA to confirm handover.',
      answerHi: 'तय समय पर किचन जाएँ और अपना सिंगल-यूज़ 6-अंकीय OTP या QR कोड दिखाकर खाना प्राप्त करें।',
      keywords: ['otp', 'qr', 'collect', 'how to pickup', 'ओटीपी', 'क्यूआर', 'कैसे लें'],
      category: 'PICKUP',
      sortOrder: 2,
    },
    {
      questionEn: 'Can I pause my subscription meals?',
      questionHi: 'क्या मैं अपने सब्सक्रिप्शन का मील पॉज़ (रोक) कर सकता हूँ?',
      answerEn: 'Yes. Monthly subscribers can pause meals before the 6 PM cutoff on the previous day (up to 5 days/month).',
      answerHi: 'हाँ। मंथली सब्सक्राइबर पिछले दिन शाम 6 बजे से पहले मील पॉज़ कर सकते हैं (महीने में अधिकतम 5 दिन)।',
      keywords: ['pause', 'skip', 'holiday', 'cutoff', 'पॉज़', 'छुट्टी', 'रोक'],
      category: 'SUBSCRIPTION',
      sortOrder: 3,
    },
    {
      questionEn: 'Are home kitchens hygiene and FSSAI verified?',
      questionHi: 'क्या होम किचन हाइजीन और FSSAI वेरिफाइड होते हैं?',
      answerEn: 'Yes. Every kitchen partner submits identity, address, bank, and required food compliance (FSSAI) documents reviewed by our admin team before activation.',
      answerHi: 'हाँ। हर किचन पार्टनर के पहचान, पता, बैंक और FSSAI दस्तावेज़ एक्टिवेशन से पहले वेरिफाई किए जाते हैं।',
      keywords: ['fssai', 'hygiene', 'safe', 'verified', 'clean', 'हाइजीन', 'साफ', 'सुरक्षित'],
      category: 'TRUST',
      sortOrder: 4,
    },
    {
      questionEn: 'How can a homemaker become a BANGYA kitchen partner?',
      questionHi: 'होममेकर BANGYA किचन पार्टनर कैसे बन सकते हैं?',
      answerEn: 'Apply under "Cook with us" on our website. Once verified, you set your own menu, meal slots, daily capacity, and receive transparent weekly bank settlements.',
      answerHi: 'हमारी वेबसाइट पर "Cook with us" से आवेदन करें। वेरिफिकेशन के बाद आप अपना मेन्यू व क्षमता तय करती हैं और हर हफ्ते बैंक में सीधा भुगतान पाती हैं।',
      keywords: ['partner', 'homemaker', 'cook', 'sell food', 'join kitchen', 'पार्टनर', 'घर से कमाई'],
      category: 'PARTNER',
      sortOrder: 5,
    },
  ];

  const existingFaqCount = await prisma.whatsAppFaq.count();
  if (existingFaqCount === 0) {
    await prisma.whatsAppFaq.createMany({ data: faqSeeds });
  }

  const templateSeeds = [
    {
      name: 'welcome_bangya',
      category: 'UTILITY' as const,
      language: 'en',
      bodyText: 'Namaste {{1}}! Welcome to BANGYA — Ghar Jaisa Khana, Har Roz. Share your location pin anytime to find verified home kitchens within 1 KM.',
      metaStatus: 'DRAFT' as const,
      triggerEvent: 'WELCOME',
    },
    {
      name: 'order_confirmed',
      category: 'UTILITY' as const,
      language: 'en',
      bodyText: 'Your BANGYA meal subscription {{1}} at {{2}} is confirmed! Pickup window: {{3}}. View your schedule and OTP/QR pass inside your account.',
      metaStatus: 'DRAFT' as const,
      triggerEvent: 'ORDER_CONFIRMED',
    },
    {
      name: 'meal_ready_pickup',
      category: 'UTILITY' as const,
      language: 'en',
      bodyText: 'Freshly packed! Your meal {{1}} at {{2}} is ready for self-pickup until {{3}}. Please share your single-use OTP/QR at the counter.',
      metaStatus: 'DRAFT' as const,
      triggerEvent: 'MEAL_READY',
    },
    {
      name: 'payment_confirmed',
      category: 'UTILITY' as const,
      language: 'en',
      bodyText: 'Payment of {{1}} received for BANGYA reference {{2}}. Your receipt is available in your dashboard.',
      metaStatus: 'DRAFT' as const,
      triggerEvent: 'PAYMENT_CONFIRMED',
    },
    {
      name: 'subscription_renewal_reminder',
      category: 'UTILITY' as const,
      language: 'en',
      bodyText: 'Hi {{1}}, your BANGYA plan at {{2}} ends on {{3}}. Renew early to keep your daily seat reserved.',
      metaStatus: 'DRAFT' as const,
      triggerEvent: 'RENEWAL_REMINDER',
    },
  ];

  for (const t of templateSeeds) {
    await prisma.whatsAppTemplate.upsert({
      where: { name: t.name },
      update: {},
      create: t,
    });
  }

  // 5. Realistic active Subscriptions, MealOrders & per-user AI Memories (for BANGYA AI companion)
  const brijeshCustomer = await prisma.user.upsert({
    where: { email: 'brijesh.customer@example.com' },
    update: {},
    create: {
      fullName: 'Brijesh Bhardwaj',
      email: 'brijesh.customer@example.com',
      phone: '+918953148406',
      passwordHash: customerHash,
      role: UserRole.CUSTOMER,
      emailVerified: true,
      phoneVerified: true,
      customerProfile: { create: { dietPref: DietType.VEG } },
    },
  });

  const sunitaKitchen = await prisma.kitchen.findUnique({
    where: { slug: 'sunitas-ghar-rasoi' },
    include: { mealSlots: true, menuItems: true },
  });

  if (sunitaKitchen) {
    const lunchSlot = sunitaKitchen.mealSlots.find((s) => s.type === SlotType.LUNCH);
    const dinnerSlot = sunitaKitchen.mealSlots.find((s) => s.type === SlotType.DINNER);
    const rajmaItem = sunitaKitchen.menuItems.find((m) => !m.isSundaySpecial) ?? sunitaKitchen.menuItems[0];

    const tomorrow = new Date(today);
    tomorrow.setUTCDate(today.getUTCDate() + 1);

    const end15 = new Date(today);
    end15.setUTCDate(today.getUTCDate() + 14);

    if (lunchSlot) {
      const brijeshSub = await prisma.subscription.upsert({
        where: { code: 'SUB-BNG-BRIJESH-01' },
        update: {},
        create: {
          code: 'SUB-BNG-BRIJESH-01',
          customerId: brijeshCustomer.id,
          kitchenId: sunitaKitchen.id,
          slotId: lunchSlot.id,
          planType: 'FIFTEEN_DAY',
          status: 'ACTIVE',
          startDate: today,
          endDate: end15,
          totalMeals: 15,
          unitPricePaise: lunchSlot.pricePerMealPaise,
          subtotalPaise: lunchSlot.fifteenDayPricePaise,
          totalPaise: lunchSlot.fifteenDayPricePaise,
          commissionBps: BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS,
          pickupAddressSnapshot: sunitaKitchen.addressLine,
          distanceMeters: 256,
        },
      });

      const aaravSub = await prisma.subscription.upsert({
        where: { code: 'SUB-BNG-AARAV-01' },
        update: {},
        create: {
          code: 'SUB-BNG-AARAV-01',
          customerId: customer.id,
          kitchenId: sunitaKitchen.id,
          slotId: lunchSlot.id,
          planType: 'MONTHLY',
          status: 'ACTIVE',
          startDate: today,
          endDate: new Date(today.getTime() + 29 * 86400_000),
          totalMeals: 30,
          unitPricePaise: lunchSlot.pricePerMealPaise,
          subtotalPaise: lunchSlot.monthlyPricePaise,
          totalPaise: lunchSlot.monthlyPricePaise,
          commissionBps: BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS,
          pickupAddressSnapshot: sunitaKitchen.addressLine,
          distanceMeters: 256,
        },
      });

      await prisma.mealOrder.upsert({
        where: { orderCode: 'ORD-BNG-BRIJESH-TODAY' },
        update: {},
        create: {
          orderCode: 'ORD-BNG-BRIJESH-TODAY',
          subscriptionId: brijeshSub.id,
          customerId: brijeshCustomer.id,
          kitchenId: sunitaKitchen.id,
          slotId: lunchSlot.id,
          menuItemId: rajmaItem?.id ?? null,
          serviceDate: today,
          itemTitle: rajmaItem?.name ?? 'Homestyle Lunch Thali',
          pricePaise: lunchSlot.pricePerMealPaise,
          prepStatus: 'PREPARING',
          pickupStatus: 'PENDING',
        },
      });

      await prisma.mealOrder.upsert({
        where: { orderCode: 'ORD-BNG-BRIJESH-TMRW' },
        update: {},
        create: {
          orderCode: 'ORD-BNG-BRIJESH-TMRW',
          subscriptionId: brijeshSub.id,
          customerId: brijeshCustomer.id,
          kitchenId: sunitaKitchen.id,
          slotId: lunchSlot.id,
          menuItemId: rajmaItem?.id ?? null,
          serviceDate: tomorrow,
          itemTitle: 'Dal Tadka, Aloo Gobhi & 3 Ghee Phulkas',
          pricePaise: lunchSlot.pricePerMealPaise,
          prepStatus: 'SCHEDULED',
          pickupStatus: 'PENDING',
        },
      });

      await prisma.mealOrder.upsert({
        where: { orderCode: 'ORD-BNG-AARAV-TODAY' },
        update: {},
        create: {
          orderCode: 'ORD-BNG-AARAV-TODAY',
          subscriptionId: aaravSub.id,
          customerId: customer.id,
          kitchenId: sunitaKitchen.id,
          slotId: lunchSlot.id,
          menuItemId: rajmaItem?.id ?? null,
          serviceDate: today,
          itemTitle: rajmaItem?.name ?? 'Homestyle Lunch Thali',
          pricePaise: lunchSlot.pricePerMealPaise,
          prepStatus: 'PREPARING',
          pickupStatus: 'PENDING',
        },
      });

      await prisma.mealOrder.upsert({
        where: { orderCode: 'ORD-BNG-AARAV-TMRW' },
        update: {},
        create: {
          orderCode: 'ORD-BNG-AARAV-TMRW',
          subscriptionId: aaravSub.id,
          customerId: customer.id,
          kitchenId: sunitaKitchen.id,
          slotId: dinnerSlot?.id ?? lunchSlot.id,
          menuItemId: rajmaItem?.id ?? null,
          serviceDate: tomorrow,
          itemTitle: 'Paneer Bhurji & 3 Soft Phulkas',
          pricePaise: (dinnerSlot ?? lunchSlot).pricePerMealPaise,
          prepStatus: 'SCHEDULED',
          pickupStatus: 'PENDING',
        },
      });
    }

    // Seed personal AI memories (strictly scoped per userId)
    const memories = [
      {
        userId: customer.id,
        key: 'preferred_lunch_time',
        label: 'Preferred Lunch Pickup',
        value: '1:00 PM IST',
        category: 'TIMING' as const,
      },
      {
        userId: customer.id,
        key: 'diet_preference',
        label: 'Diet & Spice Preference',
        value: 'Pure Veg, mild spice, low oil',
        category: 'DIET' as const,
      },
      {
        userId: customer.id,
        key: 'regular_kitchen',
        label: 'Regular Home Kitchen',
        value: "Sunita's Ghar Rasoi",
        category: 'KITCHEN' as const,
      },
      {
        userId: brijeshCustomer.id,
        key: 'preferred_lunch_time',
        label: 'Preferred Lunch Pickup',
        value: '12:45 PM IST',
        category: 'TIMING' as const,
      },
      {
        userId: brijeshCustomer.id,
        key: 'diet_preference',
        label: 'Diet Preference',
        value: 'Pure Veg, homestyle dal & phulka',
        category: 'DIET' as const,
      },
      {
        userId: brijeshCustomer.id,
        key: 'notification_channel',
        label: 'Ready Alert Preference',
        value: 'In-app & WhatsApp notification',
        category: 'NOTIFICATION' as const,
      },
    ];

    for (const mem of memories) {
      await prisma.aiMemory.upsert({
        where: { userId_key: { userId: mem.userId, key: mem.key } },
        update: {},
        create: mem,
      });
    }

    // Partner personal memory + Chef-at-Home Model B seed
    const sunitaUser = await prisma.user.findUnique({ where: { email: 'sunita.rasoi@bangya.in' } });
    if (sunitaUser) {
      await prisma.aiMemory.upsert({
        where: { userId_key: { userId: sunitaUser.id, key: 'prep_reminder_time' } },
        update: {},
        create: {
          userId: sunitaUser.id,
          key: 'prep_reminder_time',
          label: 'Morning Prep Briefing',
          value: '09:30 AM IST daily',
          category: 'TIMING',
        },
      });
      await prisma.aiMemory.upsert({
        where: { userId_key: { userId: sunitaUser.id, key: 'assistant_language' } },
        update: {},
        create: {
          userId: sunitaUser.id,
          key: 'assistant_language',
          label: 'Preferred Voice Language',
          value: 'Hinglish / Hindi',
          category: 'PREFERENCE',
        },
      });

      await prisma.chefProfile.upsert({
        where: { userId: sunitaUser.id },
        update: {},
        create: {
          userId: sunitaUser.id,
          specialty: 'North Indian Homestyle & Festive Thalis',
          yearsExperience: 18,
          serviceRadiusKm: 5,
          isAvailableForBooking: true,
          bio: 'Family recipes perfected over 18 years — available for weekend gatherings, family dinners, and freshly cooked meal prep right at your home kitchen.',
          hourlyRatePaise: 35000, // ₹350/hour
        },
      });

      const existingRules = await prisma.dishPricingRule.count({
        where: { kitchenId: sunitaKitchen.id },
      });
      if (existingRules === 0) {
        await prisma.dishPricingRule.createMany({
          data: [
            {
              kitchenId: sunitaKitchen.id,
              slotId: lunchSlot?.id ?? null,
              dishName: 'Royal Family Thali Prep (Dal Makhani, Paneer & Phulkas)',
              basePricePaise: 60000,
              perHeadPricePaise: 14000,
              minHeadcount: 2,
              maxHeadcount: 15,
              durationHours: 3,
              isActive: true,
            },
            {
              kitchenId: sunitaKitchen.id,
              slotId: dinnerSlot?.id ?? null,
              dishName: 'Sunday Home Biryani & Raita Feast',
              basePricePaise: 75000,
              perHeadPricePaise: 16500,
              minHeadcount: 4,
              maxHeadcount: 20,
              durationHours: 3,
              isActive: true,
            },
          ],
        });
      }
    }
  }

  console.log(`Seed complete! Admin: ${admin.email} | Customer: ${customer.email} | Brijesh: ${brijeshCustomer.email}`);
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
