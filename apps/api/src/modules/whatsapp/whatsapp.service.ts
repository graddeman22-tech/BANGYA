import crypto from 'node:crypto';
import { Prisma, type WhatsAppConversation } from '@prisma/client';
import { BANGYA_CONSTANTS, formatDistanceMeters, formatINR } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { getPublicBusinessConfig } from '../../config/business.js';
import {
  isWithinCustomerCareWindow,
  sendWhatsAppTemplate,
  sendWhatsAppText,
} from '../../providers/whatsapp.js';
import { detectLanguage, generateGroundedAiReply, type DetectedLanguage } from '../../providers/ai.js';

export interface InboundWhatsAppPayload {
  waId: string;
  profileName?: string;
  waMessageId?: string;
  messageType: 'TEXT' | 'LOCATION';
  text?: string;
  lat?: number;
  lng?: number;
  isSimulated?: boolean;
}

const DEFAULT_BOT_CONFIG = {
  id: 'default',
  botEnabled: true,
  aiEnabled: true,
  aiProvider: 'grounded',
  welcomeMessageEn:
    'Namaste! Welcome to BANGYA — Ghar Jaisa Khana, Har Roz.\n\nI am your 24/7 WhatsApp assistant. You can ask me in English or Hindi about:\n• Nearby home kitchens within 1 KM (share your location pin!)\n• Menus, prices & Sunday Specials\n• 15-day & monthly subscriptions\n• Order status (for linked accounts)\n• Complaints, refunds or human support\n\nReply STOP anytime to opt out.',
  welcomeMessageHi:
    'नमस्ते! BANGYA — घर जैसा खाना, हर रोज़ में आपका स्वागत है।\n\nमैं आपका 24/7 WhatsApp सहायक हूँ। आप हिंदी या English में पूछ सकते हैं:\n• 1 KM के अंदर होम किचन (अपनी लोकेशन शेयर करें!)\n• मेन्यू, दाम और संडे स्पेशल\n• 15-दिन और मंथली सब्सक्रिप्शन\n• ऑर्डर स्टेटस (लिंक्ड अकाउंट के लिए)\n• शिकायत, रिफंड या सपोर्ट टीम\n\nकभी भी बंद करने के लिए STOP लिखें।',
  fallbackMessageEn:
    'I want to share only verified BANGYA details. You can share your location pin to discover kitchens within 1 KM, ask about 15-day/monthly plans, or reply "human" to raise a request for our support team.',
  fallbackMessageHi:
    'मैं केवल सटीक BANGYA जानकारी ही साझा करता हूँ। 1 KM के अंदर किचन देखने के लिए अपनी लोकेशन शेयर करें, 15-दिन/मंथली प्लान के बारे में पूछें, या सपोर्ट टीम से बात करने के लिए "सपोर्ट" लिखें।',
  humanHandoverMessageEn:
    'I have flagged this conversation for our BANGYA support team. Note: live support hours are 08:00 AM – 09:00 PM IST. We will reply here as soon as an agent reviews your query. Reply "AI" anytime to resume automated help.',
  humanHandoverMessageHi:
    'मैंने आपकी चैट BANGYA सपोर्ट टीम को भेज दी है। सहायता समय: सुबह 08:00 – रात 09:00 IST। जैसे ही टीम सदस्य आपका संदेश देखेंगे, यहीं जवाब देंगे। ऑटोमेटेड सहायता के लिए "AI" लिखें।',
  businessHoursStart: '08:00',
  businessHoursEnd: '21:00',
  autoNotifyOrderConfirm: true,
  autoNotifyMealReady: true,
  autoNotifyPayment: true,
  autoNotifyRenewal: true,
};

export async function getOrCreateBotConfig() {
  return prisma.whatsAppBotConfig.upsert({
    where: { id: 'default' },
    update: {},
    create: DEFAULT_BOT_CONFIG,
  });
}

function normalizeWaId(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

async function logDelivery(params: {
  conversationId?: string;
  messageId?: string;
  eventType: string;
  statusCode?: number;
  payload?: unknown;
  errorMessage?: string;
}) {
  await prisma.whatsAppDeliveryLog.create({
    data: {
      conversationId: params.conversationId ?? null,
      messageId: params.messageId ?? null,
      eventType: params.eventType,
      statusCode: params.statusCode ?? null,
      payloadJson: (params.payload ?? {}) as Prisma.InputJsonValue,
      errorMessage: params.errorMessage ?? null,
    },
  });
}

async function findLinkedUserByWaId(waId: string) {
  const last10 = waId.slice(-10);
  return prisma.user.findFirst({
    where: {
      OR: [
        { phone: `+${waId}` },
        { phone: waId },
        { phone: { endsWith: last10 } },
      ],
    },
    select: { id: true, fullName: true, email: true, phone: true, role: true },
  });
}

async function fetchNearbyKitchens(lat: number, lng: number) {
  return prisma.$queryRaw<
    Array<{
      id: string;
      slug: string;
      name: string;
      locality: string;
      avgRating: number;
      distanceMeters: number;
    }>
  >(Prisma.sql`
    SELECT
      k.id, k.slug, k.name, k.locality, k."avgRating",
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
        ${BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS}
      )
    ORDER BY "distanceMeters" ASC
    LIMIT 5
  `);
}

function classifyIntent(text: string): string {
  const lower = text.trim().toLowerCase();
  if (/^(stop|unsubscribe|opt out|रुको|बंद)$/i.test(lower)) return 'OPT_OUT';
  if (/^(start|subscribe|शुरू|चालू)$/i.test(lower)) return 'OPT_IN';
  if (/^(ai|bot|resume ai)$/i.test(lower)) return 'RESUME_AI';
  if (/(human|agent|call me|support team|talk to person|सपोर्ट|इंसान|एजेंट|मदद चाहिए|baat karni)/i.test(lower))
    return 'HUMAN_HANDOVER';
  if (/(complain|complaint|bad food|stale|issue|problem|shikayat|खराब|शिकायत|गंदा|cold food)/i.test(lower))
    return 'COMPLAINT';
  if (/(refund|cancel|cancellation|money back|रिफंड|कैंसल|रद्द|पैसे वापस)/i.test(lower))
    return 'REFUND_CANCEL';
  if (/(order|status|pickup|otp|qr|ready|mera order|ऑर्डर|पिकअप|ओटीपी|तैयार)/i.test(lower))
    return 'ORDER_STATUS';
  if (/(subscri|15[- ]?day|monthly|plan|renewal|renew|सब्सक्रिप्शन|मंथली|प्लान|15 दिन)/i.test(lower))
    return 'SUBSCRIPTION_INFO';
  if (/(menu|price|cost|rate|biryani|thali|sunday special|available|दाम|मेन्यू|कीमत|थाली|स्पेशल|rate kya|kitne)/i.test(lower))
    return 'MENU_PRICING';
  if (/(near|nearby|location|kitchen|1 ?km|distance|radius|koramangala|पास|किचन|लोकेशन|कहाँ|कहां)/i.test(lower))
    return 'NEARBY_KITCHENS';
  if (/(register|sign ?up|account|link|login|अकाउंट|रजिस्टर|लॉगिन)/i.test(lower))
    return 'ACCOUNT_LINK';
  if (/(feedback|review|rating|फीडबैक|रिव्यू|अच्छा)/i.test(lower))
    return 'FEEDBACK';
  if (/(hi|hello|hey|namaste|namaskar|hii|नमस्ते|हैलो|प्रणाम)/i.test(lower))
    return 'GREETING';
  return 'FAQ_OR_GENERAL';
}

async function matchFaq(text: string) {
  const faqs = await prisma.whatsAppFaq.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });
  const lower = text.toLowerCase();
  let best: { faq: (typeof faqs)[number]; score: number } | null = null;

  for (const faq of faqs) {
    let score = 0;
    for (const kw of faq.keywords) {
      if (kw.trim() && lower.includes(kw.trim().toLowerCase())) score += 2;
    }
    if (lower.includes(faq.questionEn.toLowerCase().slice(0, 18))) score += 1;
    if (score > 0 && (!best || score > best.score)) {
      best = { faq, score };
    }
  }
  return best?.faq ?? null;
}

export async function sendAndRecordOutboundMessage(params: {
  conversation: WhatsAppConversation;
  body: string;
  aiGenerated?: boolean;
  intentDetected?: string;
  latencyMs?: number;
  senderAdminId?: string;
  forceTemplateName?: string;
  templateLanguage?: string;
  templateParams?: string[];
  allowOutsideWindow?: boolean;
}) {
  const { conversation, body } = params;

  if (!conversation.optedIn && !params.forceTemplateName) {
    await logDelivery({
      conversationId: conversation.id,
      eventType: 'SKIPPED_OPTED_OUT',
      payload: { waId: conversation.waId },
    });
    return null;
  }

  const within24h = isWithinCustomerCareWindow(conversation.lastInboundAt);
  let sendResult;

  if (params.forceTemplateName) {
    sendResult = await sendWhatsAppTemplate(
      conversation.waId,
      params.forceTemplateName,
      params.templateLanguage ?? 'en',
      params.templateParams ?? []
    );
  } else if (within24h || params.allowOutsideWindow) {
    sendResult = await sendWhatsAppText(conversation.waId, body);
  } else {
    const errorMessage =
      'Outside Meta 24-hour customer care window. Use an approved WhatsApp template message.';
    const failedMsg = await prisma.whatsAppMessage.create({
      data: {
        conversationId: conversation.id,
        direction: 'OUTBOUND',
        messageType: 'TEXT',
        body,
        deliveryStatus: 'FAILED',
        errorCode: 'META_24H_WINDOW_CLOSED',
        errorMessage,
        aiGenerated: params.aiGenerated ?? false,
        intentDetected: params.intentDetected ?? null,
        senderAdminId: params.senderAdminId ?? null,
      },
    });
    await logDelivery({
      conversationId: conversation.id,
      messageId: failedMsg.id,
      eventType: 'OUTBOUND_BLOCKED_24H_WINDOW',
      statusCode: 400,
      errorMessage,
    });
    return failedMsg;
  }

  const deliveryStatus = sendResult.success
    ? sendResult.simulated
      ? 'SIMULATED'
      : 'SENT'
    : 'FAILED';

  const msg = await prisma.whatsAppMessage.create({
    data: {
      conversationId: conversation.id,
      waMessageId: sendResult.waMessageId ?? null,
      direction: 'OUTBOUND',
      messageType: params.forceTemplateName ? 'TEMPLATE' : 'TEXT',
      body,
      deliveryStatus,
      errorCode: sendResult.errorCode ?? null,
      errorMessage: sendResult.errorMessage ?? null,
      aiGenerated: params.aiGenerated ?? false,
      intentDetected: params.intentDetected ?? null,
      latencyMs: params.latencyMs ?? null,
      senderAdminId: params.senderAdminId ?? null,
      metadataJson: {
        simulated: sendResult.simulated,
        templateName: params.forceTemplateName ?? null,
      },
    },
  });

  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { lastOutboundAt: new Date() },
  });

  await logDelivery({
    conversationId: conversation.id,
    messageId: msg.id,
    eventType: sendResult.success
      ? sendResult.simulated
        ? 'OUTBOUND_SIMULATED'
        : 'OUTBOUND_SENT'
      : 'OUTBOUND_FAILED',
    statusCode: sendResult.statusCode,
    errorMessage: sendResult.errorMessage,
    payload: { waMessageId: sendResult.waMessageId ?? null, simulated: sendResult.simulated },
  });

  return msg;
}

export async function processInboundWhatsAppMessage(payload: InboundWhatsAppPayload) {
  const waId = normalizeWaId(payload.waId);
  const config = await getOrCreateBotConfig();
  const business = getPublicBusinessConfig();
  const now = new Date();

  // Idempotency guard against duplicate Meta webhook retries
  if (payload.waMessageId) {
    const duplicate = await prisma.whatsAppMessage.findUnique({
      where: { waMessageId: payload.waMessageId },
    });
    if (duplicate) {
      return { duplicate: true, messageId: duplicate.id };
    }
  }

  const linkedUser = await findLinkedUserByWaId(waId);

  let conversation = await prisma.whatsAppConversation.findUnique({ where: { waId } });
  const isNew = !conversation;

  if (!conversation) {
    conversation = await prisma.whatsAppConversation.create({
      data: {
        waId,
        profileName: payload.profileName ?? linkedUser?.fullName ?? null,
        userId: linkedUser?.id ?? null,
        lastInboundAt: now,
        optedIn: true,
        unreadCount: 1,
      },
    });
  } else {
    conversation = await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: {
        profileName: payload.profileName ?? conversation.profileName ?? linkedUser?.fullName ?? null,
        userId: conversation.userId ?? linkedUser?.id ?? null,
        lastInboundAt: now,
        unreadCount: { increment: 1 },
      },
    });
  }

  const textBody =
    payload.messageType === 'LOCATION'
      ? `Shared location: ${payload.lat?.toFixed(5)}, ${payload.lng?.toFixed(5)}`
      : (payload.text ?? '').trim();

  const lang: DetectedLanguage =
    payload.messageType === 'LOCATION'
      ? (conversation.language as DetectedLanguage)
      : detectLanguage(textBody);

  const inboundMsg = await prisma.whatsAppMessage.create({
    data: {
      conversationId: conversation.id,
      waMessageId: payload.waMessageId ?? `in_${crypto.randomUUID()}`,
      direction: 'INBOUND',
      messageType: payload.messageType,
      body: textBody || '[Empty message]',
      deliveryStatus: payload.isSimulated ? 'SIMULATED' : 'RECEIVED',
      metadataJson:
        payload.messageType === 'LOCATION'
          ? { lat: payload.lat, lng: payload.lng }
          : { simulated: Boolean(payload.isSimulated) },
    },
  });

  await logDelivery({
    conversationId: conversation.id,
    messageId: inboundMsg.id,
    eventType: payload.isSimulated ? 'INBOUND_SIMULATED' : 'INBOUND_RECEIVED',
    payload: { waId, messageType: payload.messageType },
  });

  const isHindi = lang === 'HI' || lang === 'HINGLISH';
  const intent = payload.messageType === 'LOCATION' ? 'LOCATION_DISCOVERY' : classifyIntent(textBody);

  // Handle compliance OPT-OUT / OPT-IN always, even if bot paused
  if (intent === 'OPT_OUT') {
    conversation = await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { optedIn: false, optedOutAt: now, lastIntent: intent, language: lang },
    });
    const replyText = isHindi
      ? 'आप BANGYA WhatsApp संदेशों से सफलतापूर्वक ऑप्ट-आउट हो गए हैं। दोबारा शुरू करने के लिए START लिखें।'
      : 'You have been opted out of BANGYA WhatsApp updates. Reply START anytime if you wish to re-subscribe.';
    const outbound = await sendAndRecordOutboundMessage({
      conversation: { ...conversation, optedIn: true }, // final confirmation required by Meta policy
      body: replyText,
      intentDetected: intent,
      allowOutsideWindow: true,
    });
    return { duplicate: false, conversationId: conversation.id, intent, inboundMsg, outboundMsg: outbound };
  }

  if (intent === 'OPT_IN') {
    conversation = await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { optedIn: true, optedOutAt: null, lastIntent: intent, language: lang },
    });
    const replyText = isHindi
      ? 'वापस स्वागत है! BANGYA WhatsApp सेवा फिर से चालू है। आप 1 KM के अंदर किचन या अपने प्लान के बारे में पूछ सकते हैं।'
      : 'Welcome back! BANGYA WhatsApp updates are active again. Ask about nearby 1 KM kitchens, menus, or subscriptions anytime.';
    const outbound = await sendAndRecordOutboundMessage({ conversation, body: replyText, intentDetected: intent });
    return { duplicate: false, conversationId: conversation.id, intent, inboundMsg, outboundMsg: outbound };
  }

  if (intent === 'RESUME_AI') {
    conversation = await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { mode: 'AI_ACTIVE', lastIntent: intent, language: lang },
    });
    const outbound = await sendAndRecordOutboundMessage({
      conversation,
      body: isHindi
        ? 'BANGYA AI सहायक फिर से सक्रिय है। बताइए मैं आपकी क्या मदद करूँ?'
        : 'BANGYA AI assistant is active again. How can I help you today?',
      intentDetected: intent,
      aiGenerated: true,
    });
    return { duplicate: false, conversationId: conversation.id, intent, inboundMsg, outboundMsg: outbound };
  }

  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { language: lang, lastIntent: intent },
  });

  // Respect Bot Disabled or Human Handover mode
  if (!config.botEnabled || conversation.mode === 'HUMAN_HANDOVER' || conversation.mode === 'PAUSED') {
    return {
      duplicate: false,
      conversationId: conversation.id,
      intent,
      inboundMsg,
      outboundMsg: null,
      skippedReason: !config.botEnabled ? 'BOT_DISABLED' : conversation.mode,
    };
  }

  // Handle explicit Human Handover escalation
  if (intent === 'HUMAN_HANDOVER') {
    conversation = await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { mode: 'HUMAN_HANDOVER', lastIntent: intent },
    });
    const reply = isHindi ? config.humanHandoverMessageHi : config.humanHandoverMessageEn;
    const outbound = await sendAndRecordOutboundMessage({
      conversation,
      body: reply,
      intentDetected: intent,
      aiGenerated: false,
    });
    return { duplicate: false, conversationId: conversation.id, intent, inboundMsg, outboundMsg: outbound };
  }

  // Build strictly fact-grounded data from the real BANGYA PostgreSQL/PostGIS database
  let nearbyKitchensSummary = '';
  let menuAndPriceSummary = '';
  let orderSummary = 'Customer account not linked yet.';
  let deterministicReply = isHindi ? config.fallbackMessageHi : config.fallbackMessageEn;
  let matchedFaqAnswer: string | null = null;

  const pilotLat = payload.lat ?? conversation.pendingLat ?? BANGYA_CONSTANTS.PILOT_LOCALITY.lat;
  const pilotLng = payload.lng ?? conversation.pendingLng ?? BANGYA_CONSTANTS.PILOT_LOCALITY.lng;

  if (intent === 'LOCATION_DISCOVERY' || intent === 'NEARBY_KITCHENS') {
    if (payload.messageType === 'LOCATION' && payload.lat != null && payload.lng != null) {
      await prisma.whatsAppConversation.update({
        where: { id: conversation.id },
        data: { pendingLat: payload.lat, pendingLng: payload.lng },
      });
    }
    const nearby = await fetchNearbyKitchens(pilotLat, pilotLng);
    if (nearby.length === 0) {
      nearbyKitchensSummary = 'No approved kitchens within 1000 meters.';
      deterministicReply = isHindi
        ? `इस लोकेशन से 1 KM के अंदर अभी कोई वेरिफाइड BANGYA किचन उपलब्ध नहीं है। हम तेज़ी से विस्तार कर रहे हैं। आप वेबसाइट पर देख सकते हैं: ${env.PUBLIC_WEB_URL}`
        : `There are no verified BANGYA home kitchens within 1 KM of this location yet. We enforce a strict 1 KM walking radius for fresh self-pickup. Browse active localities at ${env.PUBLIC_WEB_URL}`;
    } else {
      const list = nearby
        .map((k, i) => `${i + 1}. ${k.name} (${formatDistanceMeters(k.distanceMeters)}, ★${k.avgRating.toFixed(1)}) → ${env.PUBLIC_WEB_URL}/kitchens/${k.slug}`)
        .join('\n');
      nearbyKitchensSummary = list;
      deterministicReply = isHindi
        ? `1 KM के अंदर उपलब्ध वेरिफाइड BANGYA किचन (सेल्फ-पिकअप, ₹0 डिलीवरी शुल्क):\n\n${list}\n\nमेन्यू और दाम जानने के लिए "menu" लिखें।`
        : `Verified BANGYA kitchens within 1 KM (self-pickup only, ₹0 delivery fee):\n\n${list}\n\nReply "menu" for real pricing or tap a link to view slots.`;
    }
  } else if (intent === 'MENU_PRICING' || intent === 'SUBSCRIPTION_INFO') {
    const kitchens = await prisma.kitchen.findMany({
      where: { status: 'APPROVED' },
      include: {
        mealSlots: { where: { isActive: true }, orderBy: { pricePerMealPaise: 'asc' } },
        menuItems: { where: { isAvailable: true, isSundaySpecial: true }, take: 2 },
      },
      take: 3,
      orderBy: { avgRating: 'desc' },
    });
    const lines = kitchens.map((k) => {
      const slotText = k.mealSlots
        .map(
          (s) =>
            `${s.type}: ${formatINR(s.pricePerMealPaise)}/meal · 15-day ${formatINR(s.fifteenDayPricePaise)} · Monthly ${formatINR(s.monthlyPricePaise)}`
        )
        .join(' | ');
      const sunday = k.menuItems[0]
        ? `\n   Sunday Special: ${k.menuItems[0].name} (${formatINR(k.menuItems[0].pricePaise)})`
        : '';
      return `• ${k.name} (${k.locality})\n   ${slotText}${sunday}`;
    });
    menuAndPriceSummary = lines.join('\n');
    deterministicReply = isHindi
      ? `ताज़ा BANGYA मेन्यू और असली सब्सक्रिप्शन दाम (सेल्फ-पिकअप, कोई डिलीवरी शुल्क नहीं):\n\n${menuAndPriceSummary}\n\nसब्सक्रिप्शन बुक करने के लिए सुरक्षित लिंक: ${env.PUBLIC_WEB_URL}/#nearby`
      : `Live BANGYA kitchen pricing (self-pickup only, ₹0 delivery fee):\n\n${menuAndPriceSummary}\n\nCompare menus, allergens & live seat capacity securely at ${env.PUBLIC_WEB_URL}/#nearby`;
  } else if (intent === 'ORDER_STATUS') {
    if (!conversation.userId) {
      deterministicReply = isHindi
        ? `आपकी प्राइवेसी के लिए हम बिना अकाउंट वेरिफाई किए ऑर्डर विवरण साझा नहीं करते। कृपया अपना अकाउंट लिंक/लॉगिन करें: ${env.PUBLIC_WEB_URL}/login`
        : `To protect your privacy, we only share order details for linked, verified BANGYA accounts. Please sign in or register here: ${env.PUBLIC_WEB_URL}/login`;
    } else {
      const orders = await prisma.mealOrder.findMany({
        where: { customerId: conversation.userId },
        include: { kitchen: { select: { name: true } } },
        orderBy: { serviceDate: 'desc' },
        take: 3,
      });
      const subs = await prisma.subscription.findMany({
        where: { customerId: conversation.userId, status: { in: ['ACTIVE', 'PAUSED'] } },
        include: { kitchen: { select: { name: true } } },
        take: 2,
      });
      if (orders.length === 0 && subs.length === 0) {
        orderSummary = 'No active subscriptions or orders found.';
        deterministicReply = isHindi
          ? `आपके लिंक्ड अकाउंट (${linkedUser?.fullName ?? ''}) पर अभी कोई सक्रिय सब्सक्रिप्शन या ऑर्डर नहीं मिला। नए प्लान देखें: ${env.PUBLIC_WEB_URL}/#nearby`
          : `I checked your linked account (${linkedUser?.fullName ?? ''}) and found no active subscriptions or meal orders yet. Explore kitchens within 1 KM at ${env.PUBLIC_WEB_URL}/#nearby`;
      } else {
        const subText = subs.map((s) => `${s.code}: ${s.kitchen.name} (${s.planType}, ${s.status})`).join('\n');
        const orderText = orders
          .map((o) => `${o.orderCode}: ${o.itemTitle} — ${o.prepStatus} / Pickup: ${o.pickupStatus}`)
          .join('\n');
        orderSummary = `${subText}\n${orderText}`.trim();
        deterministicReply = isHindi
          ? `आपके हालिया BANGYA अपडेट:\n${orderSummary}\n\nपिकअप OTP/QR के लिए देखें: ${env.PUBLIC_WEB_URL}/kitchens`
          : `Here are your latest verified BANGYA updates:\n${orderSummary}\n\nView your pickup OTP/QR pass at ${env.PUBLIC_WEB_URL}/kitchens`;
      }
    }
  } else if (intent === 'COMPLAINT' || intent === 'REFUND_CANCEL') {
    const ticketCode = `TKT-WA-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (conversation.userId) {
      await prisma.supportTicket.create({
        data: {
          ticketCode,
          userId: conversation.userId,
          category: intent === 'REFUND_CANCEL' ? 'REFUND_REQUEST' : 'FOOD_QUALITY',
          subject: `WhatsApp ${intent === 'REFUND_CANCEL' ? 'Refund/Cancel' : 'Complaint'}`,
          description: textBody,
          status: 'OPEN',
        },
      });
    }
    await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { mode: 'HUMAN_HANDOVER' },
    });
    deterministicReply = isHindi
      ? conversation.userId
        ? `हमें असुविधा के लिए खेद है। आपकी शिकायत/अनुरोध टिकट ${ticketCode} के रूप में दर्ज कर दी गई है और हमारी टीम को भेज दी गई है (सहायता समय: ${business.contact.supportHours})।`
        : `हमें असुविधा के लिए खेद है। मैंने यह चैट हमारी सपोर्ट टीम को भेज दी है (समय: ${business.contact.supportHours})। रिफंड/कैंसलेशन के लिए कृपया अपने रजिस्टर्ड नंबर से लॉगिन करें: ${env.PUBLIC_WEB_URL}/login`
      : conversation.userId
        ? `We are sorry for the inconvenience. Your request has been logged as ticket ${ticketCode} and escalated to our support team (${business.contact.supportHours}).`
        : `We are sorry for the inconvenience. I have escalated this chat to our human support team (${business.contact.supportHours}). For verified refund tracking, please also sign in at ${env.PUBLIC_WEB_URL}/login`;
  } else if (intent === 'ACCOUNT_LINK') {
    deterministicReply = isHindi
      ? `अपना BANGYA अकाउंट बनाने या लिंक करने के लिए इस सुरक्षित लिंक पर जाएं: ${env.PUBLIC_WEB_URL}/register\n(वही मोबाइल नंबर इस्तेमाल करें जिससे आप WhatsApp कर रहे हैं।)`
      : `Register or link your BANGYA account securely at ${env.PUBLIC_WEB_URL}/register using the same mobile number you use on WhatsApp. Once registered, I can show your real orders and subscriptions here.`;
  } else if (intent === 'FEEDBACK') {
    deterministicReply = isHindi
      ? `आपके फीडबैक के लिए धन्यवाद! आप अपना सुझाव हमें यहीं लिख सकते हैं या वेबसाइट पर दे सकते हैं: ${env.PUBLIC_WEB_URL}/contact`
      : `Thank you for sharing feedback with BANGYA! Reply with your thoughts here or submit a detailed note at ${env.PUBLIC_WEB_URL}/contact.`;
  } else if (intent === 'GREETING' || isNew) {
    deterministicReply = isHindi ? config.welcomeMessageHi : config.welcomeMessageEn;
  } else {
    const matched = await matchFaq(textBody);
    if (matched) {
      await prisma.whatsAppFaq.update({ where: { id: matched.id }, data: { hitCount: { increment: 1 } } });
      matchedFaqAnswer = isHindi && matched.answerHi ? matched.answerHi : matched.answerEn;
      deterministicReply = matchedFaqAnswer;
    }
  }

  let finalReply = deterministicReply;
  let latencyMs = 0;
  let aiGenerated = true;

  if (config.aiEnabled && intent !== 'COMPLAINT' && intent !== 'REFUND_CANCEL') {
    const aiRes = await generateGroundedAiReply(
      config.aiProvider,
      {
        language: lang,
        userMessage: textBody,
        isLinkedUser: Boolean(conversation.userId),
        userName: linkedUser?.fullName ?? null,
        companyName: business.companyName,
        siteUrl: env.PUBLIC_WEB_URL,
        supportPhone: business.contact.phoneDisplay,
        officeAddress: business.office.formatted,
        supportHours: business.contact.supportHours,
        nearbyKitchensSummary,
        menuAndPriceSummary,
        subscriptionInfoSummary: '15-day and Monthly (30-day) self-pickup plans; pause up to 5 days/month (6 PM cutoff).',
        orderSummary,
        matchedFaqAnswer,
        intent,
      },
      deterministicReply
    );
    finalReply = aiRes.reply;
    latencyMs = aiRes.latencyMs;
  }

  const outboundMsg = await sendAndRecordOutboundMessage({
    conversation,
    body: finalReply,
    aiGenerated,
    intentDetected: intent,
    latencyMs,
  });

  return {
    duplicate: false,
    conversationId: conversation.id,
    language: lang,
    intent,
    inboundMsg,
    outboundMsg,
  };
}

/**
 * Reusable outbound transactional notification helper for order, payment, meal-ready, and renewal triggers.
 */
export async function sendTransactionalWhatsAppNotification(params: {
  userId: string;
  triggerEvent: 'ORDER_CONFIRMED' | 'MEAL_READY' | 'PAYMENT_CONFIRMED' | 'RENEWAL_REMINDER';
  parameters: string[];
  fallbackBody: string;
}) {
  const config = await getOrCreateBotConfig();
  if (!config.botEnabled) return null;

  const user = await prisma.user.findUnique({
    where: { id: params.userId },
    select: { id: true, phone: true, fullName: true },
  });
  if (!user) return null;

  const waId = normalizeWaId(user.phone);
  const conversation = await prisma.whatsAppConversation.upsert({
    where: { waId },
    update: { userId: user.id },
    create: { waId, userId: user.id, profileName: user.fullName, optedIn: true },
  });

  const template = await prisma.whatsAppTemplate.findFirst({
    where: { triggerEvent: params.triggerEvent, isActive: true, metaStatus: 'APPROVED' },
  });

  return sendAndRecordOutboundMessage({
    conversation,
    body: params.fallbackBody,
    intentDetected: params.triggerEvent,
    forceTemplateName: template?.name,
    templateLanguage: template?.language ?? 'en',
    templateParams: params.parameters,
  });
}
