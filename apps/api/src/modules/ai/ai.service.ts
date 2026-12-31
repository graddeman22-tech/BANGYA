import { Prisma, type AiMemoryCategory, type UserRole } from '@prisma/client';
import { BANGYA_CONSTANTS, formatDistanceMeters, formatINR } from '@bangya/shared';
import { prisma } from '../../config/prisma.js';
import { detectLanguage, generateGroundedAiReply, type DetectedLanguage } from '../../providers/ai.js';
import { recordAuditLog } from '../../utils/audit.js';
import { Errors } from '../../utils/errors.js';
import { sendTransactionalWhatsAppNotification } from '../whatsapp/whatsapp.service.js';
import type { AuthUser } from '../../middleware/auth.js';
import { env } from '../../config/env.js';
import { getPublicBusinessConfig } from '../../config/business.js';
import { syncOrderCalendarEvents } from '../../utils/calendarSync.js';

function startOfUtcDay(offsetDays = 0) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
}

function getPersonaRole(role: UserRole): 'CUSTOMER' | 'PARTNER' {
  return role === 'PARTNER' ? 'PARTNER' : 'CUSTOMER';
}

export async function getOrCreateActiveAiConversation(user: AuthUser) {
  const personaRole = getPersonaRole(user.role);
  let conv = await prisma.aiConversation.findFirst({
    where: { userId: user.id, personaRole, isActive: true },
    orderBy: { updatedAt: 'desc' },
    include: {
      messages: { orderBy: { createdAt: 'asc' }, take: 40 },
    },
  });
  if (!conv) {
    conv = await prisma.aiConversation.create({
      data: {
        userId: user.id,
        personaRole,
        title: personaRole === 'PARTNER' ? 'Kitchen Partner AI' : 'Customer Companion AI',
      },
      include: { messages: true },
    });
  }
  return conv;
}

export async function getAiCompanionBootstrap(user: AuthUser) {
  const personaRole = getPersonaRole(user.role);
  const today = startOfUtcDay(0);
  const tomorrow = startOfUtcDay(1);

  const [conversation, memories, notifications, activityLogs, pendingActions] = await Promise.all([
    getOrCreateActiveAiConversation(user),
    prisma.aiMemory.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.aiActivityLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 12,
    }),
    prisma.aiPendingAction.findMany({
      where: {
        userId: user.id,
        confirmedAt: null,
        cancelledAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  let roleData: Record<string, unknown> = {};

  if (personaRole === 'PARTNER') {
    const partner = await prisma.partnerProfile.findUnique({
      where: { userId: user.id },
      include: { kitchens: { include: { mealSlots: true } } },
    });
    const kitchenIds = partner?.kitchens.map((k) => k.id) ?? [];

    const [todayOrders, tomorrowOrders, ledgerTotals] = await Promise.all([
      kitchenIds.length
        ? prisma.mealOrder.findMany({
            where: { kitchenId: { in: kitchenIds }, serviceDate: today },
            include: {
              customer: { select: { fullName: true } },
              slot: { select: { type: true, label: true, pickupWindowStart: true, pickupWindowEnd: true } },
            },
            orderBy: { createdAt: 'asc' },
          })
        : [],
      kitchenIds.length
        ? prisma.mealOrder.findMany({
            where: { kitchenId: { in: kitchenIds }, serviceDate: tomorrow },
            include: {
              customer: { select: { fullName: true } },
              slot: { select: { type: true, label: true, pickupWindowStart: true, pickupWindowEnd: true } },
            },
          })
        : [],
      partner
        ? prisma.partnerLedgerEntry.groupBy({
            by: ['type'],
            where: { partnerProfileId: partner.id },
            _sum: { amountPaise: true },
          })
        : [],
    ]);

    roleData = {
      kitchens: partner?.kitchens.map((k) => ({ id: k.id, name: k.name, status: k.status, locality: k.locality })) ?? [],
      todayOrders: todayOrders.map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        customerName: o.customer.fullName,
        itemTitle: o.itemTitle,
        slotType: o.slot.type,
        pickupWindow: `${o.slot.pickupWindowStart}–${o.slot.pickupWindowEnd}`,
        prepStatus: o.prepStatus,
        pickupStatus: o.pickupStatus,
        pricePaise: o.pricePaise,
      })),
      tomorrowSchedule: {
        totalMeals: tomorrowOrders.length,
        orders: tomorrowOrders.map((o) => ({
          id: o.id,
          orderCode: o.orderCode,
          customerName: o.customer.fullName,
          itemTitle: o.itemTitle,
          slotType: o.slot.type,
        })),
      },
      earningsSummary: ledgerTotals.map((t) => ({
        type: t.type,
        amountPaise: t._sum.amountPaise ?? 0,
      })),
    };
  } else {
    const [orders, subscriptions] = await Promise.all([
      prisma.mealOrder.findMany({
        where: { customerId: user.id, serviceDate: { gte: today } },
        include: {
          kitchen: { select: { id: true, name: true, locality: true } },
          slot: { select: { type: true, label: true, pickupWindowStart: true, pickupWindowEnd: true } },
        },
        orderBy: { serviceDate: 'asc' },
        take: 10,
      }),
      prisma.subscription.findMany({
        where: { customerId: user.id },
        include: {
          kitchen: { select: { name: true, locality: true } },
          slot: { select: { type: true, label: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 5,
      }),
    ]);

    roleData = {
      upcomingOrders: orders.map((o) => ({
        id: o.id,
        orderCode: o.orderCode,
        kitchenName: o.kitchen.name,
        itemTitle: o.itemTitle,
        serviceDate: o.serviceDate.toISOString().slice(0, 10),
        slotType: o.slot.type,
        pickupWindow: `${o.slot.pickupWindowStart}–${o.slot.pickupWindowEnd}`,
        prepStatus: o.prepStatus,
        pickupStatus: o.pickupStatus,
        pricePaise: o.pricePaise,
      })),
      subscriptions: subscriptions.map((s) => ({
        id: s.id,
        code: s.code,
        kitchenName: s.kitchen.name,
        planType: s.planType,
        slotType: s.slot.type,
        status: s.status,
        startDate: s.startDate.toISOString().slice(0, 10),
        endDate: s.endDate.toISOString().slice(0, 10),
        totalPaise: s.totalPaise,
      })),
    };
  }

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      personaRole,
    },
    conversation: {
      id: conversation.id,
      personaRole: conversation.personaRole,
      messages: conversation.messages,
    },
    memories,
    notifications,
    activityLogs,
    pendingActions,
    roleData,
    avatarAssets: {
      glbUrl: '/models/bangya-avatar.glb',
      talkingHeadCompatible: true,
      requiredRig: 'Mixamo-compatible rig + 52 ARKit + 15 Oculus viseme blend shapes',
    },
  };
}

function extractMinutes(text: string): number {
  const m = text.match(/(\d{1,3})\s*(min|minute|minutes|मिनट)/i);
  if (m) return Math.min(180, Math.max(5, Number(m[1])));
  return 15;
}

function extractCustomerQueryFromPartnerReady(text: string): string | null {
  const cleaned = text.replace(/bangya[,:\s]*/gi, '').trim();
  const hiMatch = cleaned.match(/^(.+?)\s+ka\s+(?:khana|order|tiffin|lunch|dinner|meal)/i);
  if (hiMatch) return hiMatch[1].trim();
  const hiDev = cleaned.match(/^(.+?)\s+का\s+(?:खाना|ऑर्डर|टिफिन|लंच|डिनर)/);
  if (hiDev) return hiDev[1].trim();
  const enMatch = cleaned.match(/mark\s+(.+?)(?:'s)?\s+(?:order|meal|food|lunch|dinner)\s+(?:as\s+)?ready/i);
  if (enMatch) return enMatch[1].trim();
  const enReady = cleaned.match(/^(.+?)(?:'s)?\s+(?:order|meal|food)\s+is\s+ready/i);
  if (enReady) return enReady[1].trim();
  return null;
}

function extractMemoryFact(text: string): { key: string; label: string; value: string; category: AiMemoryCategory } | null {
  const timeMatch = text.match(/(?:remember|yaad rakhna|prefer)\s+(?:my\s+)?(?:preferred\s+)?(lunch|dinner|breakfast)\s+(?:time\s+is\s+|at\s+)?([0-9: ]+(?:am|pm)?)/i);
  if (timeMatch) {
    const slot = timeMatch[1].toLowerCase();
    return {
      key: `preferred_${slot}_time`,
      label: `Preferred ${slot[0].toUpperCase()}${slot.slice(1)} Time`,
      value: timeMatch[2].trim(),
      category: 'TIMING',
    };
  }
  return null;
}

export async function processAiCompanionUtterance(
  user: AuthUser,
  input: { text: string; channel?: 'VOICE' | 'TEXT'; conversationId?: string }
) {
  const personaRole = getPersonaRole(user.role);
  const channel = input.channel ?? 'VOICE';
  const rawText = input.text.trim();
  const lang: DetectedLanguage = detectLanguage(rawText);
  const isHindi = lang === 'HI' || lang === 'HINGLISH';
  const lower = rawText.toLowerCase();

  let conversation = input.conversationId
    ? await prisma.aiConversation.findFirst({ where: { id: input.conversationId, userId: user.id } })
    : null;
  if (!conversation) {
    conversation = await getOrCreateActiveAiConversation(user);
  }

  await prisma.aiMessage.create({
    data: {
      conversationId: conversation.id,
      userId: user.id,
      sender: 'USER',
      text: rawText,
      language: lang,
      avatarState: 'LISTENING',
      metadataJson: { channel },
    },
  });

  let reply = '';
  let intent = 'GENERAL';
  let actionType: string | null = null;
  let actionStatus: 'EXECUTED' | 'PENDING_CONFIRMATION' | 'CLARIFICATION_NEEDED' | 'DENIED' = 'EXECUTED';
  let avatarState: 'SPEAKING' | 'SUCCESS' | 'ERROR' = 'SPEAKING';
  let pendingAction: { id: string; summary: string; toolName: string } | null = null;
  const today = startOfUtcDay(0);
  const tomorrow = startOfUtcDay(1);

  const memories = await prisma.aiMemory.findMany({ where: { userId: user.id } });

  if (personaRole === 'PARTNER') {
    const partner = await prisma.partnerProfile.findUnique({
      where: { userId: user.id },
      include: { kitchens: { select: { id: true, name: true } } },
    });
    const kitchenIds = partner?.kitchens.map((k) => k.id) ?? [];

    // 1. Mark order ready: "BANGYA, Brijesh ka khana ready hai"
    if (/(ready|तैयार|tayar|taiyar)/i.test(rawText) && /(khana|order|meal|tiffin|lunch|dinner|खाना|ऑर्डर|टिफिन)/i.test(rawText)) {
      intent = 'MARK_ORDER_READY';
      actionType = 'MARK_ORDER_READY';
      const customerNameHint = extractCustomerQueryFromPartnerReady(rawText);

      if (kitchenIds.length === 0) {
        reply = isHindi
          ? 'आपके अकाउंट से अभी कोई वेरिफाइड किचन जुड़ा नहीं है।'
          : 'No kitchen is linked to your partner account yet.';
        avatarState = 'ERROR';
        actionStatus = 'DENIED';
      } else {
        const candidates = await prisma.mealOrder.findMany({
          where: {
            kitchenId: { in: kitchenIds },
            serviceDate: today,
            prepStatus: { in: ['SCHEDULED', 'PREPARING'] },
            ...(customerNameHint
              ? { customer: { fullName: { contains: customerNameHint, mode: 'insensitive' } } }
              : {}),
          },
          include: {
            customer: { select: { id: true, fullName: true } },
            kitchen: { select: { id: true, name: true } },
            slot: { select: { type: true, pickupWindowStart: true, pickupWindowEnd: true } },
          },
        });

        if (candidates.length === 0) {
          actionStatus = 'CLARIFICATION_NEEDED';
          avatarState = 'SPEAKING';
          reply = isHindi
            ? customerNameHint
              ? `आज "${customerNameHint}" का कोई पेंडिंग ऑर्डर आपके किचन में नहीं मिला। कृपया ग्राहक का पूरा नाम या ऑर्डर कोड बताएं।`
              : 'आज के लिए कोई पेंडिंग ऑर्डर नहीं मिला जिसे रेडी मार्क किया जा सके।'
            : customerNameHint
              ? `I couldn't find a pending order today for "${customerNameHint}" in your kitchen. Please check the customer name or order code.`
              : 'I found no pending orders to mark ready right now.';
        } else if (candidates.length > 1) {
          actionStatus = 'CLARIFICATION_NEEDED';
          avatarState = 'SPEAKING';
          const list = candidates
            .map((c, i) => `${i + 1}. ${c.customer.fullName} — ${c.itemTitle} (${c.orderCode})`)
            .join('\n');
          reply = isHindi
            ? `मुझे ${candidates.length} मिलते-जुलते ऑर्डर मिले। कृपया बताएं कि कौन-सा ऑर्डर रेडी मार्क करूँ:\n${list}`
            : `I found ${candidates.length} matching orders. Please tell me which order code to mark ready:\n${list}`;
        } else {
          const order = candidates[0];
          await prisma.mealOrder.update({
            where: { id: order.id },
            data: { prepStatus: 'READY_FOR_PICKUP', markedReadyAt: new Date() },
          });

          const customerMsg =
            'Aapka khana ready ho gaya hai. Kitchen Partner ne pickup ke liye inform kiya hai.';
          await prisma.notification.create({
            data: {
              userId: order.customer.id,
              channel: 'IN_APP',
              type: 'MEAL_READY',
              title: `${order.kitchen.name}: Khana Ready`,
              body: customerMsg,
              dataJson: { mealOrderId: order.id, orderCode: order.orderCode },
            },
          });

          await syncOrderCalendarEvents({
            mealOrderId: order.id,
            customerId: order.customer.id,
            partnerUserId: user.id,
            kitchenId: order.kitchen.id,
            kitchenName: order.kitchen.name,
            customerName: order.customer.fullName,
            subscriptionId: order.subscriptionId,
            itemTitle: order.itemTitle,
            serviceDate: order.serviceDate,
            startTime: order.slot.pickupWindowStart,
            endTime: order.slot.pickupWindowEnd,
            eventType: 'MEAL_READY',
            status: 'READY_FOR_PICKUP',
          }).catch(() => {});

          // Non-blocking WhatsApp notification trigger (uses Meta Cloud API if configured)
          void sendTransactionalWhatsAppNotification({
            userId: order.customer.id,
            triggerEvent: 'MEAL_READY',
            parameters: [order.itemTitle, order.kitchen.name, order.slot.pickupWindowEnd],
            fallbackBody: `${customerMsg} (${order.itemTitle}, pickup until ${order.slot.pickupWindowEnd}).`,
          }).catch(() => {});

          await recordAuditLog({
            actorId: user.id,
            actorRole: user.role,
            action: 'AI_MARK_ORDER_READY',
            entityType: 'MealOrder',
            entityId: order.id,
            meta: { channel, customerId: order.customer.id },
          });

          avatarState = 'SUCCESS';
          actionStatus = 'EXECUTED';
          reply = isHindi
            ? `हो गया! ${order.customer.fullName} का ऑर्डर (${order.itemTitle}) READY FOR PICKUP मार्क कर दिया गया है। दोनों कैलेंडर अपडेट हो गए हैं और ग्राहक को सूचना भेज दी गई है।`
            : `Done! ${order.customer.fullName}'s order (${order.itemTitle}) is now marked READY FOR PICKUP, both calendars are updated, and the customer has been notified.`;
        }
      }
    }
    // 1b. Dish availability: "BANGYA, aaj paneer available nahi hai"
    else if (/(available nahi|not available|out of stock|khatam|बंद|उपलब्ध नहीं)/i.test(rawText) || (/(available|उपलब्ध)/i.test(rawText) && /(nahi|not|no|नहीं)/i.test(rawText))) {
      intent = 'TOGGLE_MENU_AVAILABILITY';
      actionType = 'TOGGLE_MENU_AVAILABILITY';
      const cleaned = rawText
        .replace(/bangya[,:\s]*/gi, '')
        .replace(/\b(aaj|today|is|not|available|nahi|hai|out|of|stock|khatam|please|mark|as)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      if (!kitchenIds.length || !cleaned) {
        actionStatus = 'CLARIFICATION_NEEDED';
        reply = isHindi
          ? 'कृपया बताएं कि कौन सी डिश अभी उपलब्ध नहीं है (उदाहरण: "aaj paneer available nahi hai")।'
          : 'Please specify which dish to mark unavailable (e.g., "Mark paneer unavailable today").';
      } else {
        const keyword = cleaned.split(' ')[0];
        const items = await prisma.menuItem.findMany({
          where: {
            kitchenId: { in: kitchenIds },
            name: { contains: keyword, mode: 'insensitive' },
          },
        });
        if (items.length === 0) {
          actionStatus = 'CLARIFICATION_NEEDED';
          reply = isHindi
            ? `आपके मेनू में "${keyword}" से मिलती कोई डिश नहीं मिली। कृपया Partner Studio से मेनू जांचें।`
            : `I couldn't find any menu item matching "${keyword}" in your kitchen.`;
        } else {
          await prisma.menuItem.updateMany({
            where: { id: { in: items.map((i) => i.id) } },
            data: { isAvailable: false },
          });
          await recordAuditLog({
            actorId: user.id,
            actorRole: user.role,
            action: 'AI_MENU_MARKED_UNAVAILABLE',
            entityType: 'MenuItem',
            entityId: items[0].id,
            meta: { keyword, count: items.length },
          });
          avatarState = 'SUCCESS';
          reply = isHindi
            ? `अपडेट हो गया! ${items.map((i) => i.name).join(', ')} को आज के लिए "Unavailable" मार्क कर दिया गया है।`
            : `Updated! Marked ${items.map((i) => i.name).join(', ')} as unavailable on your kitchen menu.`;
        }
      }
    }
    // 1c. Tomorrow cooking batch reminder: "kal 20 customers ke liye lunch prepare karna hai"
    else if (/(kal|tomorrow|कल)/i.test(rawText) && /(\d{1,3})/.test(rawText) && /(prepare|cook|customer|lunch|dinner|meal|बनाना|तैयार)/i.test(rawText)) {
      intent = 'SET_COOKING_SCHEDULE';
      actionType = 'SET_COOKING_SCHEDULE';
      const qtyMatch = rawText.match(/(\d{1,3})/);
      const targetQty = Math.min(500, Math.max(1, Number(qtyMatch?.[1] ?? 10)));
      const slotType = /(dinner|डिनर)/i.test(rawText) ? 'DINNER' : /(breakfast|नाश्ता)/i.test(rawText) ? 'BREAKFAST' : 'LUNCH';
      const primaryKitchen = partner?.kitchens[0];
      if (primaryKitchen) {
        const slot = await prisma.mealSlot.findFirst({ where: { kitchenId: primaryKitchen.id, type: slotType } });
        if (slot) {
          await prisma.dailyCapacity.upsert({
            where: {
              kitchenId_slotId_serviceDate: {
                kitchenId: primaryKitchen.id,
                slotId: slot.id,
                serviceDate: tomorrow,
              },
            },
            create: {
              kitchenId: primaryKitchen.id,
              slotId: slot.id,
              serviceDate: tomorrow,
              totalQty: targetQty,
              isOpen: true,
            },
            update: { totalQty: targetQty, isOpen: true },
          });
        }
        await prisma.calendarEvent.create({
          data: {
            userId: user.id,
            kitchenId: primaryKitchen.id,
            title: `Prep ${targetQty} ${slotType} meals`,
            description: `Scheduled via BANGYA AI: "${rawText}"`,
            eventType: 'COOKING_SCHEDULE',
            eventDate: tomorrow,
            startTime: slotType === 'DINNER' ? '18:00' : '10:30',
            endTime: slotType === 'DINNER' ? '20:30' : '13:30',
            status: 'SCHEDULED',
          },
        });
      }
      avatarState = 'SUCCESS';
      reply = isHindi
        ? `कैलेंडर अपडेट हो गया! कल ${targetQty} ग्राहकों के लिए ${slotType} तैयार करने का कुकिंग रिमाइंडर और कैपेसिटी सेव कर दी गई है।`
        : `Cooking calendar updated! Saved a ${slotType} preparation target of ${targetQty} customers for tomorrow.`;
    }
    // 2. Tomorrow cooking schedule: "kal ka cooking schedule batao"
    else if (/(kal|tomorrow|schedule|शेड्यूल|कल)/i.test(rawText)) {
      intent = 'COOKING_SCHEDULE';
      actionType = 'GET_COOKING_SCHEDULE';
      const orders = kitchenIds.length
        ? await prisma.mealOrder.findMany({
            where: { kitchenId: { in: kitchenIds }, serviceDate: tomorrow },
            include: {
              customer: { select: { fullName: true } },
              slot: { select: { type: true, pickupWindowStart: true, pickupWindowEnd: true } },
            },
          })
        : [];

      if (orders.length === 0) {
        reply = isHindi
          ? 'कल के लिए आपके किचन में अभी कोई शेड्यूल्ड ऑर्डर नहीं है।'
          : 'You have no scheduled meal orders for tomorrow yet.';
      } else {
        const lines = orders.map(
          (o) => `• ${o.slot.type}: ${o.customer.fullName} — ${o.itemTitle} (${o.slot.pickupWindowStart}–${o.slot.pickupWindowEnd})`
        );
        reply = isHindi
          ? `कल का आपका कुकिंग शेड्यूल (कुल ${orders.length} मील):\n${lines.join('\n')}`
          : `Tomorrow's cooking schedule (${orders.length} meals total):\n${lines.join('\n')}`;
      }
      avatarState = 'SUCCESS';
    }
    // 3. Earnings
    else if (/(earning|payout|income|paisa|कमाई|पेआउट|भुगतान)/i.test(rawText)) {
      intent = 'PARTNER_EARNINGS';
      actionType = 'GET_PARTNER_EARNINGS';
      const totals = partner
        ? await prisma.partnerLedgerEntry.groupBy({
            by: ['type'],
            where: { partnerProfileId: partner.id },
            _sum: { amountPaise: true },
          })
        : [];
      if (totals.length === 0) {
        reply = isHindi
          ? 'आपके लेजर में अभी कोई सेटल्ड अर्निंग एंट्री दर्ज नहीं है। साप्ताहिक पेआउट हर सोमवार को वेरिफाइड बैंक खाते में प्रोसेस होता है।'
          : 'There are no settled ledger entries yet. Weekly payouts are reconciled every Monday to your verified bank account.';
      } else {
        const summary = totals.map((t) => `${t.type}: ${formatINR(t._sum.amountPaise ?? 0)}`).join(', ');
        reply = isHindi ? `आपका लेजर सारांश: ${summary}` : `Your verified ledger summary: ${summary}`;
      }
      avatarState = 'SPEAKING';
    }
    // 4. Incoming orders / daily workload
    else if (/(order|workload|incoming|pending|kitne|ऑर्डर|काम)/i.test(rawText)) {
      intent = 'INCOMING_ORDERS';
      actionType = 'GET_INCOMING_ORDERS';
      const orders = kitchenIds.length
        ? await prisma.mealOrder.findMany({
            where: { kitchenId: { in: kitchenIds }, serviceDate: today },
            include: { customer: { select: { fullName: true } }, slot: { select: { type: true } } },
          })
        : [];
      const readyCount = orders.filter((o) => o.prepStatus === 'READY_FOR_PICKUP').length;
      const pendingCount = orders.filter((o) => o.prepStatus === 'PREPARING' || o.prepStatus === 'SCHEDULED').length;
      const list = orders.map((o) => `• ${o.customer.fullName}: ${o.itemTitle} (${o.prepStatus})`).join('\n');
      reply = orders.length
        ? isHindi
          ? `आज कुल ${orders.length} ऑर्डर हैं (${readyCount} रेडी, ${pendingCount} पेंडिंग):\n${list}`
          : `Today's workload: ${orders.length} orders (${readyCount} ready, ${pendingCount} preparing/scheduled):\n${list}`
        : isHindi
          ? 'आज के लिए कोई ऑर्डर नहीं मिला।'
          : 'You have no orders scheduled for today.';
      avatarState = 'SPEAKING';
    }
    // 5. Fallback partner guidance
    else {
      const memLine = memories.length ? `\n(Preferences remembered: ${memories.map((m) => m.value).join('; ')})` : '';
      reply = isHindi
        ? `नमस्ते ${user.fullName}! आप मुझसे कह सकती हैं:\n• "Brijesh ka khana ready hai"\n• "kal ka cooking schedule batao"\n• "aaj ke orders dikhao"\n• "meri earnings batao"${memLine}`
        : `Hi ${user.fullName}! Try asking me naturally:\n• "Brijesh ka khana ready hai"\n• "What is tomorrow's cooking schedule?"\n• "Show today's incoming orders"\n• "Check my earnings summary"${memLine}`;
    }
  } else {
    // ─────────── CUSTOMER AI ASSISTANT ───────────
    const memoryFact = extractMemoryFact(rawText);
    if (memoryFact) {
      intent = 'SAVE_MEMORY';
      actionType = 'UPSERT_MEMORY';
      await prisma.aiMemory.upsert({
        where: { userId_key: { userId: user.id, key: memoryFact.key } },
        update: { value: memoryFact.value, label: memoryFact.label, source: 'VOICE' },
        create: { userId: user.id, ...memoryFact, source: 'VOICE' },
      });
      avatarState = 'SUCCESS';
      reply = isHindi
        ? `याद रख लिया! मैंने आपकी पसंद सेव कर ली है: ${memoryFact.label} → ${memoryFact.value}।`
        : `Got it! I saved this to your personal memory: ${memoryFact.label} → ${memoryFact.value}.`;
    }
    // 1. Late arrival notification to kitchen partner
    else if (/(late|लेट|der|देर|minute|मिनट)/i.test(rawText) && /(kitchen|partner|bata|बता|inform|message)/i.test(rawText)) {
      intent = 'NOTIFY_KITCHEN_LATE';
      actionType = 'NOTIFY_KITCHEN_LATE';
      const minutes = extractMinutes(rawText);
      const activeOrder = await prisma.mealOrder.findFirst({
        where: { customerId: user.id, serviceDate: today },
        include: {
          kitchen: {
            select: {
              id: true,
              name: true,
              partnerProfile: { select: { userId: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!activeOrder) {
        avatarState = 'ERROR';
        actionStatus = 'CLARIFICATION_NEEDED';
        reply = isHindi
          ? 'आज के लिए आपका कोई सक्रिय ऑर्डर नहीं मिला जिसे लेकर किचन पार्टनर को सूचित किया जाए।'
          : "I couldn't find an active meal order for today to notify your kitchen partner about.";
      } else {
        await prisma.notification.create({
          data: {
            userId: activeOrder.kitchen.partnerProfile.userId,
            channel: 'IN_APP',
            type: 'CUSTOMER_LATE_ARRIVAL',
            title: `${user.fullName} arriving ~${minutes} min late`,
            body: `${user.fullName} informed via BANGYA AI that they will pick up ${activeOrder.itemTitle} (${activeOrder.orderCode}) approximately ${minutes} minutes late.`,
            dataJson: { mealOrderId: activeOrder.id, minutesLate: minutes },
          },
        });
        await recordAuditLog({
          actorId: user.id,
          actorRole: user.role,
          action: 'AI_NOTIFY_KITCHEN_LATE',
          entityType: 'MealOrder',
          entityId: activeOrder.id,
          meta: { minutesLate: minutes, channel },
        });
        avatarState = 'SUCCESS';
        reply = isHindi
          ? `सूचना भेज दी गई! ${activeOrder.kitchen.name} को बता दिया गया है कि आप लगभग ${minutes} मिनट लेट पहुंचेंगे।`
          : `Sent! I've notified ${activeOrder.kitchen.name} that you'll arrive roughly ${minutes} minutes late for pickup.`;
      }
    }
    // 1b. Customer reschedule: "BANGYA, mera kal ka lunch 8 PM par schedule kar do"
    else if (/(schedule|reschedule|shift|time|शेड्यूल|समय)/i.test(rawText) && /(am|pm|\d{1,2}:\d{2}|baje|बजे)/i.test(rawText)) {
      intent = 'RESCHEDULE_MEAL';
      actionType = 'RESCHEDULE_MEAL';
      const timeMatch = rawText.match(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|\d{1,2}\s*baje)/i);
      const targetTime = timeMatch ? timeMatch[1].replace(/\s*baje/i, ':00').toUpperCase().trim() : '20:00';
      const isTomorrow = /(kal|tomorrow|कल)/i.test(rawText);
      const targetDate = isTomorrow ? tomorrow : today;

      const order = await prisma.mealOrder.findFirst({
        where: { customerId: user.id, serviceDate: targetDate, prepStatus: { in: ['SCHEDULED', 'PREPARING'] } },
        include: {
          kitchen: { include: { partnerProfile: { select: { userId: true } } } },
          slot: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      if (!order) {
        actionStatus = 'CLARIFICATION_NEEDED';
        reply = isHindi
          ? `${isTomorrow ? 'कल' : 'आज'} के लिए आपका कोई सक्रिय मील ऑर्डर नहीं मिला जिसे रिशेड्यूल किया जाए।`
          : `I couldn't find an upcoming meal order for ${isTomorrow ? 'tomorrow' : 'today'} to reschedule.`;
      } else {
        await prisma.mealOrder.update({
          where: { id: order.id },
          data: { notes: [order.notes, `Requested pickup: ${targetTime}`].filter(Boolean).join(' · ') },
        });
        await syncOrderCalendarEvents({
          mealOrderId: order.id,
          customerId: user.id,
          partnerUserId: order.kitchen.partnerProfile.userId,
          kitchenId: order.kitchenId,
          kitchenName: order.kitchen.name,
          customerName: user.fullName,
          subscriptionId: order.subscriptionId,
          itemTitle: order.itemTitle,
          serviceDate: order.serviceDate,
          startTime: targetTime,
          endTime: order.slot.pickupWindowEnd,
          eventType: 'MEAL_RESCHEDULED',
          status: 'RESCHEDULED',
          note: `Customer requested ${targetTime} via BANGYA AI`,
        });
        await prisma.notification.create({
          data: {
            userId: order.kitchen.partnerProfile.userId,
            type: 'ORDER_RESCHEDULED',
            title: `${user.fullName} requested ${targetTime}`,
            body: `${order.itemTitle} (${order.serviceDate.toISOString().slice(0, 10)}) pickup requested for ${targetTime}.`,
            dataJson: { mealOrderId: order.id, requestedTime: targetTime },
          },
        });
        avatarState = 'SUCCESS';
        reply = isHindi
          ? `हो गया! ${isTomorrow ? 'कल' : 'आज'} का आपका मील (${order.itemTitle}) ${targetTime} के लिए रिशेड्यूल कर दिया गया है, दोनों कैलेंडर अपडेट हो गए हैं और ${order.kitchen.name} को सूचित कर दिया गया है।`
          : `Done! Your ${order.itemTitle} is now rescheduled for ${targetTime}, both calendars are updated, and ${order.kitchen.name} has been notified.`;
      }
    }
    // 2. Sensitive actions (cancel / refund / pause) -> EXPLICIT CONFIRMATION REQUIRED
    else if (/(cancel|refund|pause|skip|रद्द|रिफंड|पॉज़|कैंसल)/i.test(rawText)) {
      intent = 'SENSITIVE_ACTION';
      const isCancel = /(cancel|refund|रद्द|रिफंड|कैंसल)/i.test(rawText);
      const target = isCancel
        ? await prisma.subscription.findFirst({
            where: { customerId: user.id, status: 'ACTIVE' },
            include: { kitchen: { select: { name: true } } },
          })
        : await prisma.mealOrder.findFirst({
            where: { customerId: user.id, serviceDate: tomorrow, prepStatus: 'SCHEDULED' },
            include: { kitchen: { select: { name: true } } },
          });

      if (!target) {
        actionStatus = 'CLARIFICATION_NEEDED';
        reply = isHindi
          ? 'इस अनुरोध के लिए कोई योग्य सक्रिय ऑर्डर या सब्सक्रिप्शन नहीं मिला।'
          : 'I could not find an eligible active order or subscription for that request.';
      } else {
        const toolName = isCancel ? 'REQUEST_CANCELLATION_REVIEW' : 'PAUSE_TOMORROW_MEAL';
        const summary = isCancel
          ? `Create a cancellation/refund review ticket for ${(target as { code: string; kitchen: { name: string } }).code} (${target.kitchen.name}).`
          : `Pause tomorrow's meal: ${(target as { itemTitle: string }).itemTitle} (${target.kitchen.name}).`;

        const created = await prisma.aiPendingAction.create({
          data: {
            userId: user.id,
            toolName,
            argsJson: { targetId: target.id },
            summary,
            expiresAt: new Date(Date.now() + 10 * 60 * 1000),
          },
        });
        pendingAction = { id: created.id, summary: created.summary, toolName };
        actionType = toolName;
        actionStatus = 'PENDING_CONFIRMATION';
        avatarState = 'SPEAKING';
        reply = isHindi
          ? `यह एक महत्वपूर्ण अनुरोध है। कृपया पुष्टि करें:\n${summary}\nनीचे "Confirm" दबाएं या "Cancel" चुनें।`
          : `Before I make this change, please explicitly confirm:\n${summary}\nTap Confirm below to proceed, or Cancel to abort.`;
      }
    }
    // 3. Check order status: "BANGYA, mera khana ready hua kya?"
    else if (/(ready|order|khana|status|tiffin|lunch|dinner|खाना|ऑर्डर|तैयार|स्टेटस)/i.test(rawText)) {
      intent = 'CHECK_MY_ORDER';
      actionType = 'CHECK_MY_ORDERS';
      const todayOrder = await prisma.mealOrder.findFirst({
        where: { customerId: user.id, serviceDate: today },
        include: {
          kitchen: { select: { name: true, locality: true } },
          slot: { select: { type: true, pickupWindowStart: true, pickupWindowEnd: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });

      if (!todayOrder) {
        reply = isHindi
          ? 'आज के लिए आपके अकाउंट पर कोई सक्रिय मील ऑर्डर नहीं मिला।'
          : "I couldn't find an active meal order for you today.";
      } else if (todayOrder.prepStatus === 'READY_FOR_PICKUP') {
        avatarState = 'SUCCESS';
        reply = isHindi
          ? `जी हाँ! आपका खाना (${todayOrder.itemTitle}) ${todayOrder.kitchen.name} में पिकअप के लिए READY है। पिकअप समय: ${todayOrder.slot.pickupWindowStart}–${todayOrder.slot.pickupWindowEnd}।`
          : `Yes! Your meal (${todayOrder.itemTitle}) at ${todayOrder.kitchen.name} is READY FOR PICKUP until ${todayOrder.slot.pickupWindowEnd}.`;
      } else {
        reply = isHindi
          ? `अभी आपका खाना (${todayOrder.itemTitle}) ${todayOrder.kitchen.name} में "${todayOrder.prepStatus}" स्थिति में है। पिकअप विंडो: ${todayOrder.slot.pickupWindowStart}–${todayOrder.slot.pickupWindowEnd}। तैयार होते ही आपको सूचना मिलेगी।`
          : `Your meal (${todayOrder.itemTitle}) at ${todayOrder.kitchen.name} is currently ${todayOrder.prepStatus}. Pickup window: ${todayOrder.slot.pickupWindowStart}–${todayOrder.slot.pickupWindowEnd}. I'll notify you as soon as it's ready.`;
      }
    }
    // 4. Subscription details
    else if (/(subscri|plan|15[- ]?day|monthly|सब्सक्रिप्शन|प्लान)/i.test(rawText)) {
      intent = 'CHECK_SUBSCRIPTIONS';
      actionType = 'CHECK_SUBSCRIPTIONS';
      const subs = await prisma.subscription.findMany({
        where: { customerId: user.id },
        include: { kitchen: { select: { name: true } }, slot: { select: { type: true } } },
        orderBy: { createdAt: 'desc' },
        take: 3,
      });
      if (subs.length === 0) {
        reply = isHindi
          ? 'अभी आपका कोई सक्रिय सब्सक्रिप्शन नहीं है। 1 KM के अंदर किचन देखें।'
          : 'You have no active subscriptions yet. Explore verified kitchens within 1 KM on the homepage.';
      } else {
        const list = subs
          .map((s) => `• ${s.kitchen.name} (${s.planType} ${s.slot.type}) — ${s.status}, ends ${s.endDate.toISOString().slice(0, 10)}`)
          .join('\n');
        reply = isHindi ? `आपके सब्सक्रिप्शन:\n${list}` : `Your subscriptions:\n${list}`;
      }
    }
    // 5. Nearby kitchen discovery via PostGIS
    else if (/(near|kitchen|1 ?km|discover|पास|किचन)/i.test(rawText)) {
      intent = 'DISCOVER_KITCHENS';
      actionType = 'DISCOVER_KITCHENS';
      const { lat, lng } = BANGYA_CONSTANTS.PILOT_LOCALITY;
      const nearby = await prisma.$queryRaw<Array<{ name: string; distanceMeters: number; avgRating: number }>>(Prisma.sql`
        SELECT name, "avgRating",
          ROUND(ST_Distance(location, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography))::int AS "distanceMeters"
        FROM "Kitchen"
        WHERE status = 'APPROVED' AND location IS NOT NULL
          AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, 1000)
        ORDER BY "distanceMeters" ASC
        LIMIT 5
      `);
      const list = nearby.map((k) => `• ${k.name} (${formatDistanceMeters(k.distanceMeters)}, ★${k.avgRating.toFixed(1)})`).join('\n');
      reply = isHindi
        ? `1 KM के अंदर वेरिफाइड होम किचन (सेल्फ-पिकअप, ₹0 डिलीवरी):\n${list}`
        : `Verified home kitchens within 1 KM (self-pickup, ₹0 delivery):\n${list}`;
    }
    // 6. Memory / preference inquiry or greeting
    else {
      const memText = memories.length
        ? memories.map((m) => `${m.label}: ${m.value}`).join(' · ')
        : 'None saved yet';
      reply = isHindi
        ? `नमस्ते ${user.fullName}! मैं आपका BANGYA AI साथी हूँ। आप पूछ सकते हैं:\n• "mera khana ready hua kya?"\n• "kitchen partner ko bata do main 15 minute late hoon"\n• "mera subscription dikhao"\n• "pause tomorrow's meal"\n(सेव की गई पसंद: ${memText})`
        : `Hi ${user.fullName}! I'm your personal BANGYA AI companion. Try saying:\n• "Is my food ready?"\n• "Tell the kitchen partner I'll be 15 minutes late"\n• "Show my active subscription"\n• "Remember my lunch time is 1:30 PM"\n(Saved context: ${memText})`;
    }
  }

  // Optional LLM phrasing enrichment only when external provider configured (never invents facts)
  const business = getPublicBusinessConfig();
  if (env.AI_PROVIDER !== 'grounded' && actionStatus === 'EXECUTED' && intent === 'GENERAL') {
    const aiRes = await generateGroundedAiReply(
      env.AI_PROVIDER,
      {
        language: lang,
        userMessage: rawText,
        isLinkedUser: true,
        userName: user.fullName,
        companyName: business.companyName,
        siteUrl: env.PUBLIC_WEB_URL,
        supportPhone: business.contact.phoneDisplay,
        officeAddress: business.office.formatted,
        supportHours: business.contact.supportHours,
        nearbyKitchensSummary: '',
        menuAndPriceSummary: '',
        subscriptionInfoSummary: '',
        orderSummary: reply,
        intent,
      },
      reply
    );
    reply = aiRes.reply;
  }

  const assistantMsg = await prisma.aiMessage.create({
    data: {
      conversationId: conversation.id,
      userId: user.id,
      sender: 'ASSISTANT',
      text: reply,
      language: lang,
      intent,
      actionType,
      avatarState,
      metadataJson: {
        actionStatus,
        pendingActionId: pendingAction?.id ?? null,
      },
    },
  });

  await prisma.aiActivityLog.create({
    data: {
      userId: user.id,
      role: user.role,
      action: actionType ?? intent,
      entityType: 'AiConversation',
      entityId: conversation.id,
      summary: `${channel}: "${rawText.slice(0, 80)}" → ${actionStatus}`,
      channel,
      status: actionStatus,
      metaJson: { intent, language: lang },
    },
  });

  return {
    conversationId: conversation.id,
    message: assistantMsg,
    reply,
    language: lang,
    intent,
    actionType,
    actionStatus,
    avatarState,
    pendingAction,
  };
}

export async function resolvePendingAiAction(
  user: AuthUser,
  actionId: string,
  decision: 'CONFIRM' | 'CANCEL'
) {
  const action = await prisma.aiPendingAction.findUnique({ where: { id: actionId } });
  if (!action || action.userId !== user.id) {
    throw Errors.notFound('Pending action not found');
  }
  if (action.confirmedAt || action.cancelledAt) {
    throw Errors.conflict('This confirmation was already processed');
  }
  if (action.expiresAt < new Date()) {
    throw Errors.badRequest('This confirmation has expired. Please repeat your request.');
  }

  if (decision === 'CANCEL') {
    await prisma.aiPendingAction.update({
      where: { id: actionId },
      data: { cancelledAt: new Date() },
    });
    return { status: 'CANCELLED', avatarState: 'SPEAKING', message: 'Action cancelled. No changes were made.' };
  }

  const args = action.argsJson as { targetId?: string };

  if (action.toolName === 'PAUSE_TOMORROW_MEAL' && args.targetId) {
    const order = await prisma.mealOrder.findFirst({
      where: { id: args.targetId, customerId: user.id },
    });
    if (!order) throw Errors.notFound('Meal order not found');
    await prisma.mealOrder.update({
      where: { id: order.id },
      data: { prepStatus: 'PAUSED', pausedAt: new Date() },
    });
  } else if (action.toolName === 'REQUEST_CANCELLATION_REVIEW' && args.targetId) {
    const sub = await prisma.subscription.findFirst({
      where: { id: args.targetId, customerId: user.id },
    });
    if (!sub) throw Errors.notFound('Subscription not found');
    await prisma.supportTicket.create({
      data: {
        ticketCode: `TKT-AI-${Date.now().toString(36).toUpperCase().slice(-5)}`,
        userId: user.id,
        kitchenId: sub.kitchenId,
        category: 'REFUND_REQUEST',
        subject: `AI-confirmed cancellation request (${sub.code})`,
        description: `User explicitly confirmed cancellation/refund review via BANGYA AI for ${sub.code}.`,
        status: 'OPEN',
      },
    });
  }

  await prisma.aiPendingAction.update({
    where: { id: actionId },
    data: { confirmedAt: new Date() },
  });

  await recordAuditLog({
    actorId: user.id,
    actorRole: user.role,
    action: `AI_CONFIRMED_${action.toolName}`,
    entityType: 'AiPendingAction',
    entityId: actionId,
    meta: args,
  });

  await prisma.aiActivityLog.create({
    data: {
      userId: user.id,
      role: user.role,
      action: action.toolName,
      entityType: 'AiPendingAction',
      entityId: actionId,
      summary: `Confirmed: ${action.summary}`,
      channel: 'VOICE',
      status: 'EXECUTED',
    },
  });

  return {
    status: 'CONFIRMED',
    avatarState: 'SUCCESS',
    message: `Confirmed and completed: ${action.summary}`,
  };
}
