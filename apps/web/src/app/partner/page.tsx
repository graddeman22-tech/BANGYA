'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChefHat,
  Sparkles,
  CheckCircle2,
  Plus,
  Trash2,
  Calendar,
  Wallet,
  KeyRound,
  Video,
  Package,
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

interface PartnerOverview {
  partner: {
    id: string;
    kycStatus: string;
    fssaiNumber: string | null;
    bankName: string | null;
    bankAccountMasked: string | null;
    bankVerified: boolean;
  } | null;
  kitchens: Array<{
    id: string;
    name: string;
    slug: string;
    status: string;
    locality: string;
    description: string;
    tagline: string | null;
    pickupInstructions: string | null;
    mealSlots: Array<{ id: string; type: string; label: string; defaultDailyCapacity: number }>;
  }>;
  menuItems: Array<{
    id: string;
    name: string;
    description: string;
    dietType: string;
    pricePaise: number;
    isAvailable: boolean;
    isSundaySpecial: boolean;
    slot: { id: string; label: string; type: string } | null;
  }>;
  orders: Array<{
    id: string;
    orderCode: string;
    itemTitle: string;
    serviceDate: string;
    pricePaise: number;
    prepStatus: string;
    pickupStatus: string;
    notes: string | null;
    customer: { id: string; fullName: string; phone: string };
    slot: { type: string; label: string; pickupWindowStart: string; pickupWindowEnd: string };
    kitchen: { name: string };
  }>;
  subscriptions: Array<{
    id: string;
    code: string;
    planType: string;
    status: string;
    startDate: string;
    endDate: string;
    customer: { fullName: string; email: string };
    slot: { label: string };
  }>;
  calendarEvents: Array<{
    id: string;
    title: string;
    description: string | null;
    eventDate: string;
    startTime: string | null;
    endTime: string | null;
    status: string;
  }>;
  ledgerEntries: Array<{
    id: string;
    type: string;
    amountPaise: number;
    description: string;
    createdAt: string;
  }>;
  settlements: Array<{
    id: string;
    settlementRef: string;
    weekStart: string;
    weekEnd: string;
    netPayablePaise: number;
    status: string;
    payoutRef: string | null;
  }>;
  media: Array<{
    id: string;
    type: string;
    title: string;
    fileUrl: string;
    processingStatus: string;
    createdAt: string;
  }>;
  stats: {
    todayMeals: number;
    readyNow: number;
    activeSubs: number;
    netBalancePaise: number;
  };
}

type TabKey = 'orders' | 'chefs' | 'menu' | 'calendar' | 'earnings' | 'profile';

export default function PartnerWorkspacePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<TabKey>('orders');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  // New Menu Item
  const [dishName, setDishName] = useState('');
  const [dishDesc, setDishDesc] = useState('');
  const [dishPriceRupees, setDishPriceRupees] = useState('140');
  const [dishDiet, setDishDiet] = useState<'VEG' | 'NON_VEG' | 'EGG' | 'JAIN'>('VEG');
  const [dishSpecial, setDishSpecial] = useState(false);

  // Media upload
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaFileName, setMediaFileName] = useState('kitchen-walkthrough.mp4');
  const [mediaType, setMediaType] = useState<'VIDEO' | 'PHOTO'>('VIDEO');

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  const canAccessPartner = Boolean(
    user &&
      (user.role === 'PARTNER' ||
        user.role === 'HOME_CHEF' ||
        user.role === 'ADMIN' ||
        user.role === 'SUPER_ADMIN')
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['partner-overview'],
    queryFn: () => apiRequest<PartnerOverview>('/partner/overview'),
    enabled: canAccessPartner,
  });

  const flash = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  if (authLoading || isLoading) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12"><div className="h-64 animate-pulse rounded-3xl bg-sand" /></main>
        <Footer />
      </>
    );
  }

  if (isError) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12">
          <ErrorState
            title="Could not load Partner Studio"
            message={error instanceof Error ? error.message : 'Unable to reach BANGYA API.'}
            onRetry={() => void refetch()}
          />
        </main>
        <Footer />
      </>
    );
  }

  if (!canAccessPartner) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="max-w-lg rounded-3xl border border-red-200 bg-red-50 p-8">
            <h1 className="font-display text-2xl font-bold text-red-900">Partner access required</h1>
            <p className="mt-2 text-sm text-red-800">Sign in with a Kitchen Partner or Admin account.</p>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const primaryKitchen = data?.kitchens[0];

  const handleOrderStatus = async (orderId: string, prepStatus: string) => {
    try {
      await apiRequest(`/partner/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { prepStatus },
      });
      flash(`Order updated to ${prepStatus}. Calendars synced & customer notified.`);
      await qc.invalidateQueries({ queryKey: ['partner-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Status update failed.');
    }
  };

  const handleVerifyOtp = async (orderId: string) => {
    const otp = (otpInputs[orderId] ?? '').trim();
    try {
      await apiRequest(`/partner/orders/${orderId}/verify-pickup`, {
        method: 'POST',
        body: { otp },
      });
      flash('Pickup OTP verified! Order completed & immutable ledger credited.');
      await qc.invalidateQueries({ queryKey: ['partner-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Invalid pickup OTP.');
    }
  };

  const handleAddMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/partner/menu', {
        method: 'POST',
        body: {
          kitchenId: primaryKitchen?.id,
          slotId: primaryKitchen?.mealSlots[0]?.id ?? null,
          name: dishName,
          description: dishDesc,
          dietType: dishDiet,
          pricePaise: Math.round(Number(dishPriceRupees) * 100),
          isSundaySpecial: dishSpecial,
          isAvailable: true,
        },
      });
      setDishName('');
      setDishDesc('');
      flash('Dish added to live kitchen menu.');
      await qc.invalidateQueries({ queryKey: ['partner-overview'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add dish.');
    }
  };

  const handleToggleAvailability = async (id: string, isAvailable: boolean) => {
    await apiRequest(`/partner/menu/${id}`, {
      method: 'PATCH',
      body: { isAvailable: !isAvailable },
    });
    await qc.invalidateQueries({ queryKey: ['partner-overview'] });
  };

  const handleDeleteMenu = async (id: string) => {
    await apiRequest(`/partner/menu/${id}`, { method: 'DELETE' });
    await qc.invalidateQueries({ queryKey: ['partner-overview'] });
  };

  const handleRegisterMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/partner/media', {
        method: 'POST',
        body: {
          kitchenId: primaryKitchen?.id,
          type: mediaType,
          title: mediaTitle,
          fileName: mediaFileName,
          mimeType: mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg',
          fileSizeBytes: 1200000,
          notes: 'Queued for vid2scene 3D reconstruction once CUDA worker is connected',
        },
      });
      setMediaTitle('');
      flash('Kitchen media queued (marked AWAITING_GPU_PIPELINE for video-to-3D).');
      await qc.invalidateQueries({ queryKey: ['partner-overview'] });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Media registration failed.');
    }
  };

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-canvas py-8 sm:py-12">
        <div className="bangya-container space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-line bg-surface p-6 shadow-warm">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="brand">
                  <ChefHat className="h-3.5 w-3.5" /> Kitchen Partner Studio
                </Badge>
                {data?.partner && (
                  <Badge variant={data.partner.kycStatus === 'APPROVED' ? 'sage' : 'turmeric'}>
                    KYC: {data.partner.kycStatus}
                  </Badge>
                )}
              </div>
              <h1 className="mt-3 font-display text-3xl font-bold text-ink">
                {primaryKitchen?.name ?? 'Your Home Kitchen'}
              </h1>
              <p className="mt-1 text-sm text-ink-muted">
                Manage orders, single-use OTP handover, live menu availability, cooking calendar, ledger earnings, and 3D video prep.
              </p>
            </div>
            <Link
              href="/ai"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:opacity-95"
            >
              <Sparkles className="h-4 w-4" /> Kitchen Voice AI
            </Link>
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
              { label: "Today's Meals", value: data?.stats.todayMeals ?? 0, icon: ChefHat },
              { label: 'Ready for Pickup', value: data?.stats.readyNow ?? 0, icon: CheckCircle2 },
              { label: 'Active Subscribers', value: data?.stats.activeSubs ?? 0, icon: Package },
              { label: 'Net Ledger Balance', value: formatINR(data?.stats.netBalancePaise ?? 0), icon: Wallet },
            ].map((k) => (
              <div key={k.label} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
                <k.icon className="h-5 w-5 text-brand-600" />
                <p className="mt-3 font-display text-2xl font-bold text-ink tabular-nums">{k.value}</p>
                <p className="text-xs font-medium text-ink-muted">{k.label}</p>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-line pb-3">
            {([
              ['orders', 'Orders & Pickup OTP'],
              ['chefs', 'Chef Bookings'],
              ['menu', 'Menu & Availability'],
              ['calendar', 'Cooking Calendar'],
              ['earnings', 'Earnings & Payouts'],
              ['profile', 'Kitchen & 3D Video'],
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

          {/* Orders & OTP */}
          {tab === 'orders' && (
            <div className="space-y-4">
              {data?.orders.map((o) => (
                <div key={o.id} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={o.prepStatus === 'READY_FOR_PICKUP' ? 'sage' : 'brand'}>
                          {o.prepStatus.replaceAll('_', ' ')}
                        </Badge>
                        <Badge variant={o.pickupStatus === 'PICKED_UP' ? 'sage' : 'turmeric'}>
                          {o.pickupStatus}
                        </Badge>
                        <span className="font-mono text-xs text-ink-soft">{o.orderCode}</span>
                      </div>
                      <h3 className="mt-2 font-display text-lg font-bold text-ink">
                        {o.customer.fullName} — {o.itemTitle}
                      </h3>
                      <p className="text-xs text-ink-muted">
                        {o.serviceDate.slice(0, 10)} · {o.slot.pickupWindowStart}–{o.slot.pickupWindowEnd} · {formatINR(o.pricePaise)}
                      </p>
                      {o.notes && <p className="mt-1 text-xs text-brand-700">Customer Note: {o.notes}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {o.prepStatus !== 'READY_FOR_PICKUP' && o.pickupStatus === 'PENDING' && (
                        <Button size="sm" onClick={() => void handleOrderStatus(o.id, 'READY_FOR_PICKUP')}>
                          Mark Ready &amp; Notify
                        </Button>
                      )}
                      {o.pickupStatus === 'PENDING' && (
                        <div className="flex items-center gap-1.5 rounded-xl border border-line bg-canvas p-1">
                          <KeyRound className="ml-1.5 h-3.5 w-3.5 text-ink-soft" />
                          <input
                            type="text"
                            maxLength={6}
                            value={otpInputs[o.id] ?? ''}
                            onChange={(e) => setOtpInputs((prev) => ({ ...prev, [o.id]: e.target.value }))}
                            placeholder="6-digit OTP"
                            className="w-24 bg-transparent px-1 py-1 text-xs font-mono focus:outline-none"
                          />
                          <Button size="sm" variant="outline" onClick={() => void handleVerifyOtp(o.id)}>
                            Verify Pickup
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Menu Management */}
          {tab === 'menu' && (
            <div className="grid gap-6 lg:grid-cols-12">
              <form onSubmit={handleAddMenu} className="lg:col-span-4 rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-3 h-fit">
                <h2 className="font-display text-lg font-bold text-ink flex items-center gap-2">
                  <Plus className="h-4 w-4 text-brand-600" /> Add Dish
                </h2>
                <input value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="Dish name (e.g., Shahi Paneer Thali)" className="h-10 w-full rounded-xl border border-line bg-canvas px-3 text-xs" required />
                <textarea value={dishDesc} onChange={(e) => setDishDesc(e.target.value)} placeholder="Description, roti count, dal, accompaniments" className="min-h-[80px] w-full rounded-xl border border-line bg-canvas p-3 text-xs" required />
                <div className="grid grid-cols-2 gap-2">
                  <input type="number" value={dishPriceRupees} onChange={(e) => setDishPriceRupees(e.target.value)} placeholder="Price (₹)" className="h-10 rounded-xl border border-line bg-canvas px-3 text-xs" required min={20} />
                  <select value={dishDiet} onChange={(e) => setDishDiet(e.target.value as 'VEG' | 'NON_VEG' | 'EGG' | 'JAIN')} className="h-10 rounded-xl border border-line bg-canvas px-3 text-xs">
                    <option value="VEG">VEG</option>
                    <option value="JAIN">JAIN</option>
                    <option value="EGG">EGG</option>
                    <option value="NON_VEG">NON_VEG</option>
                  </select>
                </div>
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  <input type="checkbox" checked={dishSpecial} onChange={(e) => setDishSpecial(e.target.checked)} className="accent-brand-600" />
                  Mark as Sunday Special
                </label>
                <Button type="submit" className="w-full" size="sm">Publish to Menu</Button>
              </form>

              <div className="lg:col-span-8 space-y-3">
                {data?.menuItems.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-warm">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-base font-bold text-ink">{item.name}</h3>
                        <Badge variant={item.isAvailable ? 'sage' : 'neutral'}>
                          {item.isAvailable ? 'Available' : 'Unavailable'}
                        </Badge>
                        {item.isSundaySpecial && <Badge variant="turmeric">Sunday Special</Badge>}
                      </div>
                      <p className="text-xs text-ink-muted">{item.description}</p>
                      <p className="mt-1 text-xs font-bold text-brand-700">{formatINR(item.pricePaise)} · {item.dietType}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="outline" onClick={() => void handleToggleAvailability(item.id, item.isAvailable)}>
                        {item.isAvailable ? 'Mark Sold Out' : 'Make Available'}
                      </Button>
                      <button type="button" onClick={() => void handleDeleteMenu(item.id)} className="p-2 text-ink-soft hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cooking Calendar */}
          {tab === 'calendar' && (
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-brand-600" />
                <h2 className="font-display text-xl font-bold text-ink">Cooking Schedule &amp; AI Calendar</h2>
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                Tip: Try saying in Kitchen Voice AI: &quot;BANGYA, kal 20 customers ke liye lunch prepare karna hai.&quot;
              </p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data?.calendarEvents.map((ev) => (
                  <div key={ev.id} className="rounded-2xl border border-line bg-canvas p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-brand-700">{ev.eventDate.slice(0, 10)}</span>
                      <Badge variant="neutral">{ev.status}</Badge>
                    </div>
                    <p className="mt-2 text-sm font-bold text-ink">{ev.title}</p>
                    <p className="mt-1 text-xs text-ink-muted">{ev.startTime ?? '—'} {ev.endTime ? `– ${ev.endTime}` : ''}</p>
                    {ev.description && <p className="mt-1 text-[11px] text-ink-soft">{ev.description}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Earnings & Weekly Payouts */}
          {tab === 'earnings' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm">
                <h2 className="font-display text-xl font-bold text-ink">Immutable Earnings Ledger</h2>
                <div className="mt-4 space-y-2">
                  {data?.ledgerEntries.length ? data.ledgerEntries.map((e) => (
                    <div key={e.id} className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3 text-xs">
                      <div>
                        <p className="font-bold text-ink">{e.type}</p>
                        <p className="text-ink-muted">{e.description}</p>
                      </div>
                      <span className={`font-bold tabular-nums ${e.type.includes('CREDIT') ? 'text-sage-700' : 'text-red-700'}`}>
                        {e.type.includes('CREDIT') ? '+' : '−'}{formatINR(e.amountPaise)}
                      </span>
                    </div>
                  )) : (
                    <p className="text-xs text-ink-muted">Verify a pickup OTP to automatically credit your immutable earnings ledger.</p>
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm">
                <h2 className="font-display text-xl font-bold text-ink">Weekly Settlements</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Bank: {data?.partner?.bankName ?? 'Not linked'} ({data?.partner?.bankAccountMasked ?? '—'})
                </p>
                <div className="mt-4 space-y-2">
                  {data?.settlements.length ? data.settlements.map((s) => (
                    <div key={s.id} className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3 text-xs">
                      <div>
                        <p className="font-bold text-ink">{s.settlementRef}</p>
                        <p className="text-ink-muted">{s.weekStart.slice(0, 10)} → {s.weekEnd.slice(0, 10)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-ink tabular-nums">{formatINR(s.netPayablePaise)}</p>
                        <Badge variant={s.status === 'PAID' ? 'sage' : 'turmeric'}>{s.status}</Badge>
                      </div>
                    </div>
                  )) : (
                    <p className="text-xs text-ink-muted">No weekly payout batches generated yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Profile & 3D Video Upload */}
          {tab === 'profile' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-3">
                <h2 className="font-display text-xl font-bold text-ink">Kitchen Profile &amp; Verification</h2>
                <p className="text-sm text-ink-muted"><strong>Name:</strong> {primaryKitchen?.name}</p>
                <p className="text-sm text-ink-muted"><strong>Locality:</strong> {primaryKitchen?.locality}</p>
                <p className="text-sm text-ink-muted"><strong>FSSAI:</strong> {data?.partner?.fssaiNumber ?? 'Pending'}</p>
                <p className="text-sm text-ink-muted"><strong>Status:</strong> {primaryKitchen?.status}</p>
                <Link href="/explore-3d" className="inline-flex rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-sand">
                  Preview 3D Kitchen Showcase
                </Link>
              </div>

              <div className="rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-4">
                <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
                  <Video className="h-5 w-5 text-brand-600" /> Kitchen Video Upload (3D Queue)
                </h2>
                <p className="text-xs text-ink-muted">
                  Register walkthrough videos for future{' '}
                  <code className="rounded bg-sand px-1.5 py-0.5 font-mono text-[11px] text-ink">
                    vid2scene
                  </code>{' '}
                  3D conversion (requires external CUDA GPU worker approval).
                </p>
                <form onSubmit={handleRegisterMedia} className="space-y-2">
                  <input value={mediaTitle} onChange={(e) => setMediaTitle(e.target.value)} placeholder="Title (e.g., Main Kitchen Tour)" className="h-9 w-full rounded-xl border border-line bg-canvas px-3 text-xs" required />
                  <div className="grid grid-cols-2 gap-2">
                    <input value={mediaFileName} onChange={(e) => setMediaFileName(e.target.value)} placeholder="filename.mp4" className="h-9 rounded-xl border border-line bg-canvas px-3 text-xs" required />
                    <select value={mediaType} onChange={(e) => setMediaType(e.target.value as 'VIDEO' | 'PHOTO')} className="h-9 rounded-xl border border-line bg-canvas px-3 text-xs">
                      <option value="VIDEO">VIDEO (3D Tour Queue)</option>
                      <option value="PHOTO">PHOTO</option>
                    </select>
                  </div>
                  <Button type="submit" size="sm">Queue Media</Button>
                </form>
                <div className="space-y-2 border-t border-line pt-3">
                  {data?.media.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3 text-xs">
                      <span className="font-semibold text-ink">{m.title} ({m.type})</span>
                      <Badge variant="turmeric">{m.processingStatus}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'chefs' && <ChefBookingsPanel mode="partner" kitchenId={primaryKitchen?.id} />}
        </div>
      </main>
      <Footer />
    </>
  );
}
