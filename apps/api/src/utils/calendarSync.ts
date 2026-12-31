import type { CalendarEventType } from '@prisma/client';
import { prisma } from '../config/prisma.js';

interface SyncOrderCalendarInput {
  mealOrderId: string;
  customerId: string;
  partnerUserId: string;
  kitchenId: string;
  kitchenName: string;
  customerName: string;
  subscriptionId?: string | null;
  itemTitle: string;
  serviceDate: Date;
  startTime?: string | null;
  endTime?: string | null;
  eventType: CalendarEventType;
  status: string;
  note?: string | null;
}

/**
 * Keeps both the customer's and kitchen partner's CalendarEvent rows synchronized
 * whenever an order is created, rescheduled, marked ready, paused, or completed.
 */
export async function syncOrderCalendarEvents(input: SyncOrderCalendarInput) {
  const {
    mealOrderId,
    customerId,
    partnerUserId,
    kitchenId,
    kitchenName,
    customerName,
    subscriptionId,
    itemTitle,
    serviceDate,
    startTime,
    endTime,
    eventType,
    status,
    note,
  } = input;

  const customerTitle =
    eventType === 'MEAL_READY'
      ? `Ready: ${itemTitle} (${kitchenName})`
      : eventType === 'MEAL_COMPLETED'
        ? `Picked Up: ${itemTitle}`
        : eventType === 'MEAL_PAUSED'
          ? `Paused: ${itemTitle}`
          : eventType === 'MEAL_RESCHEDULED'
            ? `Rescheduled: ${itemTitle}`
            : `Meal Pickup: ${itemTitle}`;

  const partnerTitle =
    eventType === 'MEAL_READY'
      ? `Ready for ${customerName}: ${itemTitle}`
      : eventType === 'MEAL_COMPLETED'
        ? `Completed: ${customerName} — ${itemTitle}`
        : eventType === 'MEAL_PAUSED'
          ? `Paused by ${customerName}: ${itemTitle}`
          : eventType === 'MEAL_RESCHEDULED'
            ? `Rescheduled (${customerName}): ${itemTitle}`
            : `Cook for ${customerName}: ${itemTitle}`;

  const existing = await prisma.calendarEvent.findMany({
    where: { mealOrderId, userId: { in: [customerId, partnerUserId] } },
    select: { id: true, userId: true },
  });

  const customerEvt = existing.find((e) => e.userId === customerId);
  const partnerEvt = existing.find((e) => e.userId === partnerUserId);

  const ops = [];

  if (customerEvt) {
    ops.push(
      prisma.calendarEvent.update({
        where: { id: customerEvt.id },
        data: {
          title: customerTitle,
          description: note ?? `${kitchenName} pickup slot`,
          eventType,
          eventDate: serviceDate,
          startTime: startTime ?? undefined,
          endTime: endTime ?? undefined,
          status,
        },
      })
    );
  } else {
    ops.push(
      prisma.calendarEvent.create({
        data: {
          userId: customerId,
          kitchenId,
          mealOrderId,
          subscriptionId: subscriptionId ?? null,
          title: customerTitle,
          description: note ?? `${kitchenName} pickup slot`,
          eventType,
          eventDate: serviceDate,
          startTime: startTime ?? null,
          endTime: endTime ?? null,
          status,
        },
      })
    );
  }

  if (partnerEvt) {
    ops.push(
      prisma.calendarEvent.update({
        where: { id: partnerEvt.id },
        data: {
          title: partnerTitle,
          description: note ?? `Order for ${customerName}`,
          eventType,
          eventDate: serviceDate,
          startTime: startTime ?? undefined,
          endTime: endTime ?? undefined,
          status,
        },
      })
    );
  } else {
    ops.push(
      prisma.calendarEvent.create({
        data: {
          userId: partnerUserId,
          kitchenId,
          mealOrderId,
          subscriptionId: subscriptionId ?? null,
          title: partnerTitle,
          description: note ?? `Order for ${customerName}`,
          eventType,
          eventDate: serviceDate,
          startTime: startTime ?? null,
          endTime: endTime ?? null,
          status,
        },
      })
    );
  }

  await Promise.all(ops);
}

/**
 * Computes Monday..Sunday week bounds (UTC date-only) for weekly partner settlements.
 */
export function getWeekBoundsUtc(refDate = new Date()) {
  const d = new Date(Date.UTC(refDate.getUTCFullYear(), refDate.getUTCMonth(), refDate.getUTCDate()));
  const day = d.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const weekStart = new Date(d);
  weekStart.setUTCDate(d.getUTCDate() + diffToMonday);
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekStart.getUTCDate() + 6);
  return { weekStart, weekEnd };
}

export function startOfUtcDay(offsetDays = 0) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d;
}

export function generateCode(prefix: string) {
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const ts = Date.now().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${ts}${rand}`;
}
