'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  Package,
  Bell,
  Star,
  MapPin,
  ShieldCheck,
  Sparkles,
  LifeBuoy,
  Clock,
  PauseCircle,
  CheckCircle2,
  Trash2,
  Plus,
} from 'lucide-react';
import { formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/States';
import { ChefBookingsPanel } from '@/components/chef/ChefBookingsPanel';

interface CustomerOverview {
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    whatsappOptIn: boolean;
    callOptIn: boolean;
  };
  stats: {
    activeSubscriptions: number;
    upcomingMeals: number;
    readyNow: number;
    unreadNotifications: number;
  };
  orders: Array<{
    id: string;
    orderCode: string;
    itemTitle: string;
    serviceDate: string;
    pricePaise: number;
    prepStatus: string;
    pickupStatus: string;
    orderType: string;
    notes: string | null;
    kitchen: { id: string; name: string; slug: string; locality: string; addressLine: string };
    slot: { type: string; label: string; pickupWindowStart: string; pickupWindowEnd: string };
    review: { id: string; rating: number; comment: string | null } | null;
  }>;
  subscriptions: Array<{
    id: string;
    code: string;
    planType: string;
    status: string;
    startDate: string;
    endDate: string;
    totalMeals: number;
    totalPaise: number;
    kitchen: { id: string; name: string; slug: string; locality: string };
    slot: { type: string; label: string; pickupWindowStart: string; pickupWindowEnd: string };
    payment: { reference: string; status: string; gateway: string } | null;
  }>;
  calendarEvents: Array<{
    id: string;
    title: string;
    description: string | null;
    eventType: string;
    eventDate: string;
    startTime: string | null;
    endTime: string | null;
    status: string;
  }>;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    body: string;
    readAt: string | null;
    createdAt: string;
  }>;
  tickets: Array<{
    id: string;
    ticketCode: string;
    category: string;
    subject: string;
    status: string;
    resolution: string | null;
    createdAt: string;
  }>;
  addresses: Array<{
    id: string;
    label: string;
    addressLine: string;
    landmark: string | null;
    city: string;
    pincode: string;
    isDefault: boolean;
  }>;
}

type TabKey = 'meals' | 'chefs' | 'calendar' | 'subscriptions' | 'settings' | 'support';

export default function CustomerDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>('meals');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleNote, setRescheduleNote] = useState('20:00');
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Support ticket form
  const [tCategory, setTCategory] = useState('FOOD_QUALITY');
  const [tSubject, setTSubject] = useState('');
  const [tDesc, setTDesc] = useState('');

  // Address form
  const [addrLabel, setAddrLabel] = useState('Hostel / PG');
  const [addrLine, setAddrLine] = useState('');
  const [addrCity, setAddrCity] = useState('New Delhi');
  const [addrPin, setAddrPin] = useState('110096');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['customer-overview'],
    queryFn: () => apiRequest<CustomerOverview>('/customer/overview'),
    enabled: Boolean(user),
  });

  const flash = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  const handlePause = async (orderId: string) => {
    try {
      await apiRequest(`/customer/orders/${orderId}/pause`, { method: 'POST' });
      flash('Meal paused and calendar updated.');
      await qc.invalidateQueries({ queryKey: ['customer-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not pause meal.');
    }
  };

  const handleReschedule = async (orderId: string) => {
    try {
      await apiRequest(`/customer/orders/${orderId}/reschedule`, {
        method: 'POST',
        body: { pickupTimeNote: rescheduleNote },
      });
      setRescheduleId(null);
      flash('Meal rescheduled. Kitchen partner notified & calendars updated.');
      await qc.invalidateQueries({ queryKey: ['customer-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not reschedule meal.');
    }
  };

  const handleReview = async (orderId: string) => {
    try {
      await apiRequest(`/customer/orders/${orderId}/review`, {
        method: 'POST',
        body: { rating: reviewRating, comment: reviewComment },
      });
      setReviewOrderId(null);
      setReviewComment('');
      flash('Thank you for rating your home-cooked meal!');
      await qc.invalidateQueries({ queryKey: ['customer-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not submit review.');
    }
  };

  const handleConsent = async (patch: { whatsappOptIn?: boolean; callOptIn?: boolean }) => {
    try {
      await apiRequest('/customer/consent', { method: 'PATCH', body: patch });
      flash('Communication consent preferences saved.');
      await qc.invalidateQueries({ queryKey: ['customer-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not update consent.');
    }
  };

  const handleTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/customer/tickets', {
        method: 'POST',
        body: { category: tCategory, subject: tSubject, description: tDesc },
      });
      setTSubject('');
      setTDesc('');
      flash('Support ticket created. Our team will respond shortly.');
      await qc.invalidateQueries({ queryKey: ['customer-overview'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not submit ticket.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/customer/addresses', {
        method: 'POST',
        body: {
          label: addrLabel,
          addressLine: addrLine,
          city: addrCity,
          pincode: addrPin,
          lat: 28.5912,
          lng: 77.3059,
          isDefault: true,
        },
      });
      setAddrLine('');
      flash('Saved pickup reference address.');
      await qc.invalidateQueries({ queryKey: ['customer-overview'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save address.');
    }
  };

  const handleDeleteAddress = async (id: string) => {
    await apiRequest(`/customer/addresses/${id}`, { method: 'DELETE' });
    await qc.invalidateQueries({ queryKey: ['customer-overview'] });
  };

  const handleReadNotif = async (id: string) => {
    await apiRequest(`/customer/notifications/${id}/read`, { method: 'POST' });
    await qc.invalidateQueries({ queryKey: ['customer-overview'] });
  };

  if (isError) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12">
          <ErrorState
            title="Could not load My Meals"
            message={error instanceof Error ? error.message : 'Unable to reach BANGYA API.'}
            onRetry={() => void refetch()}
          />
        </main>
        <Footer />
      </>
    );
  }

  if (authLoading || isLoading || !data) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12">
          <div className="h-64 animate-pulse rounded-3xl bg-sand" />
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-canvas py-8 sm:py-12">
        <div className="bangya-container space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-line bg-surface p-6 shadow-warm">
            <div>
              <Badge variant="sage">
                <ShieldCheck className="h-3.5 w-3.5" /> Customer Hub
              </Badge>
              <h1 className="mt-3 font-display text-3xl font-bold text-ink">
                Namaste, {data.user.fullName.split(' ')[0]}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Track daily homemade meals, manage 15-day &amp; monthly plans, view your meal calendar, and control AI consent.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/ai"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95"
              >
                <Sparkles className="h-4 w-4" /> Voice AI Assistant
              </Link>
              <Link
                href="/#nearby"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-ink hover:bg-sand"
              >
                Discover Kitchens
              </Link>
            </div>
          </div>

          {notice && (
            <div className="rounded-2xl border border-sage-600/30 bg-sage-50 px-4 py-3 text-sm font-medium text-sage-800">
              {notice}
            </div>
          )}
          {errorMsg && (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              {errorMsg}
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              { label: 'Active Plans', value: data.stats.activeSubscriptions, icon: Package, tone: 'text-brand-700' },
              { label: 'Upcoming Meals', value: data.stats.upcomingMeals, icon: Calendar, tone: 'text-ink' },
              { label: 'Ready for Pickup', value: data.stats.readyNow, icon: CheckCircle2, tone: 'text-sage-700' },
              { label: 'Unread Alerts', value: data.stats.unreadNotifications, icon: Bell, tone: 'text-amber-700' },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
                <k.icon className={`h-5 w-5 ${k.tone}`} />
                <p className="mt-3 font-display text-2xl font-bold text-ink tabular-nums">{k.value}</p>
                <p className="text-xs font-medium text-ink-muted">{k.label}</p>
              </div>
            ))}
          </div>

          {/* Navigation Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-line pb-3">
            {([
              ['meals', 'My Meals & Orders'],
              ['chefs', 'Chef Bookings'],
              ['calendar', 'Meal Calendar'],
              ['subscriptions', 'Subscriptions'],
              ['settings', 'Addresses & Consent'],
              ['support', 'Alerts & Support'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                  tab === key ? 'bg-ink text-white' : 'bg-surface text-ink-muted hover:bg-sand hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {tab === 'meals' && (
            <div className="space-y-4">
              {data.orders.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-line bg-surface p-10 text-center">
                  <p className="font-display text-lg font-bold text-ink">No meals scheduled yet</p>
                  <p className="mt-1 text-sm text-ink-muted">Explore home kitchens within 1 KM to book your first plan.</p>
                  <Link href="/#nearby" className="mt-4 inline-flex rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white">
                    Browse Nearby Kitchens
                  </Link>
                </div>
              ) : (
                data.orders.map((o) => (
                  <div key={o.id} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant={
                              o.prepStatus === 'READY_FOR_PICKUP'
                                ? 'sage'
                                : o.prepStatus === 'PAUSED'
                                  ? 'neutral'
                                  : 'brand'
                            }
                          >
                            {o.prepStatus.replaceAll('_', ' ')}
                          </Badge>
                          <Badge variant={o.pickupStatus === 'PICKED_UP' ? 'sage' : 'turmeric'}>
                            {o.pickupStatus.replaceAll('_', ' ')}
                          </Badge>
                          <span className="text-xs font-mono text-ink-soft">{o.orderCode}</span>
                        </div>
                        <h3 className="mt-2 font-display text-lg font-bold text-ink">{o.itemTitle}</h3>
                        <p className="text-sm text-ink-muted">
                          <Link href={`/kitchens/${o.kitchen.slug}`} className="font-semibold text-brand-700 hover:underline">
                            {o.kitchen.name}
                          </Link>{' '}
                          · {o.serviceDate.slice(0, 10)} · {o.slot.pickupWindowStart}–{o.slot.pickupWindowEnd}
                        </p>
                        {o.notes && <p className="mt-1 text-xs text-ink-soft">Note: {o.notes}</p>}
                      </div>
                      <div className="text-right">
                        <p className="font-display text-lg font-bold text-ink tabular-nums">{formatINR(o.pricePaise)}</p>
                        <div className="mt-2 flex flex-wrap justify-end gap-2">
                          {o.prepStatus !== 'PAUSED' && o.prepStatus !== 'READY_FOR_PICKUP' && o.pickupStatus === 'PENDING' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                leftIcon={<Clock className="h-3.5 w-3.5" />}
                                onClick={() => setRescheduleId(rescheduleId === o.id ? null : o.id)}
                              >
                                Reschedule
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<PauseCircle className="h-3.5 w-3.5" />}
                                onClick={() => void handlePause(o.id)}
                              >
                                Pause
                              </Button>
                            </>
                          )}
                          {!o.review && (
                            <Button
                              size="sm"
                              variant="outline"
                              leftIcon={<Star className="h-3.5 w-3.5" />}
                              onClick={() => setReviewOrderId(reviewOrderId === o.id ? null : o.id)}
                            >
                              Rate
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>

                    {rescheduleId === o.id && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-line bg-canvas p-3">
                        <input
                          type="text"
                          value={rescheduleNote}
                          onChange={(e) => setRescheduleNote(e.target.value)}
                          placeholder="Preferred pickup time (e.g., 20:00)"
                          className="h-9 rounded-lg border border-line bg-surface px-3 text-xs text-ink"
                        />
                        <Button size="sm" onClick={() => void handleReschedule(o.id)}>
                          Save Time &amp; Sync Calendar
                        </Button>
                      </div>
                    )}

                    {reviewOrderId === o.id && (
                      <div className="mt-4 space-y-2 rounded-xl border border-line bg-canvas p-3">
                        <div className="flex items-center gap-2">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setReviewRating(s)}
                              className={`text-lg ${s <= reviewRating ? 'text-amber-500' : 'text-ink-soft'}`}
                            >
                              ★
                            </button>
                          ))}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Share feedback on freshness & taste…"
                            className="h-9 flex-1 rounded-lg border border-line bg-surface px-3 text-xs"
                          />
                          <Button size="sm" onClick={() => void handleReview(o.id)}>
                            Submit Review
                          </Button>
                        </div>
                      </div>
                    )}
                    {o.review && (
                      <p className="mt-3 text-xs font-medium text-sage-800">
                        Your rating: {'★'.repeat(o.review.rating)} {o.review.comment ? `— "${o.review.comment}"` : ''}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'calendar' && (
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm">
              <h2 className="font-display text-xl font-bold text-ink">Synced Meal Calendar</h2>
              <p className="mt-1 text-xs text-ink-muted">
                Automatically updated whenever you book, pause, reschedule, or your kitchen partner marks food ready via dashboard or voice AI.
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.calendarEvents.length === 0 ? (
                  <p className="text-sm text-ink-muted">No calendar events yet. Book a meal or say &quot;BANGYA, mera kal ka lunch 8 PM par schedule kar do&quot;.</p>
                ) : (
                  data.calendarEvents.map((ev) => (
                    <div key={ev.id} className="rounded-2xl border border-line bg-canvas p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-brand-700">{ev.eventDate.slice(0, 10)}</span>
                        <Badge variant={ev.status === 'READY_FOR_PICKUP' || ev.status === 'PICKED_UP' ? 'sage' : 'neutral'}>
                          {ev.status}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm font-bold text-ink">{ev.title}</p>
                      <p className="mt-1 text-xs text-ink-muted">{ev.startTime ?? '—'}{ev.endTime ? ` – ${ev.endTime}` : ''}</p>
                      {ev.description && <p className="mt-1 text-[11px] text-ink-soft">{ev.description}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'subscriptions' && (
            <div className="grid gap-4 md:grid-cols-2">
              {data.subscriptions.map((s) => (
                <div key={s.id} className="rounded-2xl border border-line bg-surface p-6 shadow-warm">
                  <div className="flex items-center justify-between">
                    <Badge variant={s.status === 'ACTIVE' ? 'sage' : 'turmeric'}>{s.status}</Badge>
                    <span className="font-mono text-xs text-ink-soft">{s.code}</span>
                  </div>
                  <h3 className="mt-3 font-display text-xl font-bold text-ink">{s.kitchen.name}</h3>
                  <p className="text-sm text-ink-muted">
                    {s.planType === 'MONTHLY' ? 'Monthly (30 meals)' : '15-Day Plan (15 meals)'} · {s.slot.label}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-line pt-4 text-sm">
                    <span className="text-ink-muted">
                      {s.startDate.slice(0, 10)} → {s.endDate.slice(0, 10)}
                    </span>
                    <span className="font-display text-lg font-bold text-ink tabular-nums">{formatINR(s.totalPaise)}</span>
                  </div>
                  {s.payment && (
                    <p className="mt-2 text-[11px] text-ink-soft">
                      Payment: {s.payment.reference} · {s.payment.status} ({s.payment.gateway})
                    </p>
                  )}
                </div>
              ))}
              {data.subscriptions.length === 0 && (
                <p className="text-sm text-ink-muted">No subscriptions yet.</p>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-4">
                <h2 className="font-display text-xl font-bold text-ink">Communication &amp; AI Call Consent</h2>
                <p className="text-xs text-ink-muted">
                  BANGYA strictly requires explicit consent before sending automated WhatsApp updates or placing automated calls.
                </p>
                <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-ink">WhatsApp Order &amp; Meal Ready Alerts</p>
                    <p className="text-xs text-ink-muted">Receive pickup reminders and order status updates via WhatsApp.</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={data.user.whatsappOptIn}
                    onChange={(e) => void handleConsent({ whatsappOptIn: e.target.checked })}
                    className="h-5 w-5 accent-brand-600"
                  />
                </label>
                <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas p-4 cursor-pointer">
                  <div>
                    <p className="text-sm font-semibold text-ink">Authorized Automated Phone Calls</p>
                    <p className="text-xs text-ink-muted">Opt-in for TRAI-compliant AI pickup reminder calls (requires carrier activation).</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={data.user.callOptIn}
                    onChange={(e) => void handleConsent({ callOptIn: e.target.checked })}
                    className="h-5 w-5 accent-brand-600"
                  />
                </label>
              </div>

              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-4">
                <h2 className="font-display text-xl font-bold text-ink">Saved Pickup Locations</h2>
                <div className="space-y-2">
                  {data.addresses.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3">
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-4 w-4 text-brand-600" />
                        <div>
                          <p className="text-xs font-bold text-ink">{a.label}</p>
                          <p className="text-xs text-ink-muted">{a.addressLine}, {a.city} - {a.pincode}</p>
                        </div>
                      </div>
                      <button type="button" onClick={() => void handleDeleteAddress(a.id)} className="text-ink-soft hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddAddress} className="space-y-2 border-t border-line pt-4">
                  <div className="grid grid-cols-2 gap-2">
                    <input value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} placeholder="Label" className="h-9 rounded-lg border border-line px-3 text-xs" required />
                    <input value={addrPin} onChange={(e) => setAddrPin(e.target.value)} placeholder="6-digit Pincode" className="h-9 rounded-lg border border-line px-3 text-xs" required />
                  </div>
                  <input value={addrLine} onChange={(e) => setAddrLine(e.target.value)} placeholder="Street / PG / Hostel address" className="h-9 w-full rounded-lg border border-line px-3 text-xs" required />
                  <input value={addrCity} onChange={(e) => setAddrCity(e.target.value)} placeholder="City" className="h-9 w-full rounded-lg border border-line px-3 text-xs" required />
                  <Button type="submit" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />}>Save Address</Button>
                </form>
              </div>
            </div>
          )}

          {tab === 'support' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-3">
                <h2 className="font-display text-xl font-bold text-ink">Notifications</h2>
                {data.notifications.map((n) => (
                  <div key={n.id} className={`rounded-2xl border p-4 ${n.readAt ? 'border-line bg-canvas' : 'border-brand-600/40 bg-brand-50/40'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-ink">{n.title}</p>
                      {!n.readAt && (
                        <button type="button" onClick={() => void handleReadNotif(n.id)} className="text-[11px] font-semibold text-brand-700 hover:underline">
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">{n.body}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-4">
                <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
                  <LifeBuoy className="h-5 w-5 text-brand-600" /> Complaints &amp; Support
                </h2>
                <form onSubmit={handleTicket} className="space-y-3">
                  <select value={tCategory} onChange={(e) => setTCategory(e.target.value)} className="h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs font-medium">
                    <option value="FOOD_QUALITY">Food Quality</option>
                    <option value="MISSED_PICKUP">Missed Pickup</option>
                    <option value="PAYMENT_ISSUE">Payment Issue</option>
                    <option value="REFUND_REQUEST">Refund Request</option>
                    <option value="KITCHEN_COMPLAINT">Kitchen Complaint</option>
                    <option value="OTHER">Other</option>
                  </select>
                  <input value={tSubject} onChange={(e) => setTSubject(e.target.value)} placeholder="Subject" className="h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs" required minLength={4} />
                  <textarea value={tDesc} onChange={(e) => setTDesc(e.target.value)} placeholder="Describe your issue clearly…" className="min-h-[84px] w-full rounded-xl border border-line bg-canvas p-3 text-xs" required minLength={10} />
                  <Button type="submit" size="sm">Submit Support Ticket</Button>
                </form>
                <div className="space-y-2 border-t border-line pt-4">
                  {data.tickets.map((t) => (
                    <div key={t.id} className="rounded-xl border border-line bg-canvas p-3 text-xs">
                      <div className="flex justify-between">
                        <span className="font-bold text-ink">{t.subject}</span>
                        <Badge variant={t.status === 'RESOLVED' ? 'sage' : 'turmeric'}>{t.status}</Badge>
                      </div>
                      <p className="mt-1 text-ink-soft">{t.ticketCode} · {t.category}</p>
                      {t.resolution && <p className="mt-1 text-sage-800">Resolution: {t.resolution}</p>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'chefs' && <ChefBookingsPanel mode="customer" />}
        </div>
      </main>
      <Footer />
    </>
  );
}
