'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ShieldCheck,
  Star,
  Clock,
  MapPin,
  QrCode,
  AlertTriangle,
  ShoppingBag,
  CheckCircle2,
  Box,
} from 'lucide-react';
import { formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge, DietDot } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/States';

const FoodViewer3D = dynamic(() => import('@/components/3d/FoodViewer3D').then((m) => m.FoodViewer3D), {
  ssr: false,
  loading: () => <div className="h-[280px] animate-pulse rounded-2xl bg-sand" />,
});

interface KitchenDetail {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  description: string;
  coverImageUrl: string | null;
  addressLine: string;
  landmark: string | null;
  locality: string;
  city: string;
  pincode: string;
  cuisineTags: string[];
  dietTypes: string[];
  hygieneScore: number | null;
  fssaiVerified: boolean;
  pickupInstructions: string | null;
  avgRating: number;
  reviewCount: number;
  partnerProfile: { kycStatus: string; user: { fullName: string } };
  mealSlots: Array<{
    id: string;
    type: string;
    label: string;
    pickupWindowStart: string;
    pickupWindowEnd: string;
    pricePerMealPaise: number;
    fifteenDayPricePaise: number;
    monthlyPricePaise: number;
    defaultDailyCapacity: number;
  }>;
  menuItems: Array<{
    id: string;
    slotId: string | null;
    name: string;
    description: string;
    ingredients: string | null;
    allergens: string[];
    dietType: string;
    pricePaise: number;
    isSundaySpecial: boolean;
    isAvailable: boolean;
    imageUrl: string | null;
  }>;
}

export default function KitchenDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;
  const router = useRouter();
  const { user } = useAuth();

  const [bookingMsg, setBookingMsg] = useState<{ type: 'ok' | 'err'; text: string; otp?: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data: kitchen, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['kitchen-detail', slug],
    queryFn: () => apiRequest<KitchenDetail>(`/kitchens/${slug}`),
    enabled: Boolean(slug),
    retry: false,
  });

  const { data: payConfig } = useQuery({
    queryKey: ['payments-config'],
    queryFn: () => apiRequest<{ mode: string; checkoutMode: string; note: string }>('/payments/config'),
  });

  const handleSubscribe = async (slotId: string, planType: 'FIFTEEN_DAY' | 'MONTHLY') => {
    if (!user) {
      router.push('/login');
      return;
    }
    if (!kitchen) return;
    setBusyKey(`${slotId}-${planType}`);
    setBookingMsg(null);
    try {
      const res = await apiRequest<{ firstMealOtp: string; message: string; testMode: boolean }>(
        '/customer/subscriptions/checkout',
        {
          method: 'POST',
          body: {
            kitchenId: kitchen.id,
            slotId,
            planType,
            confirmTestMode: true,
          },
        }
      );
      setBookingMsg({
        type: 'ok',
        text: `${res.message} Head to My Meals to view your synced calendar.`,
        otp: res.firstMealOtp,
      });
    } catch (e) {
      setBookingMsg({ type: 'err', text: e instanceof Error ? e.message : 'Subscription checkout failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const handleOrderItem = async (item: KitchenDetail['menuItems'][number]) => {
    if (!user) {
      router.push('/login');
      return;
    }
    if (!kitchen) return;
    const slotId = item.slotId ?? kitchen.mealSlots[0]?.id;
    if (!slotId) {
      setBookingMsg({ type: 'err', text: 'No active pickup slot configured for this dish yet.' });
      return;
    }
    setBusyKey(`item-${item.id}`);
    setBookingMsg(null);
    try {
      const res = await apiRequest<{ pickupOtp: string }>('/customer/orders/one-time', {
        method: 'POST',
        body: {
          kitchenId: kitchen.id,
          slotId,
          menuItemId: item.id,
        },
      });
      setBookingMsg({
        type: 'ok',
        text: `Ordered "${item.name}"! Both calendars updated and kitchen partner notified (TEST MODE).`,
        otp: res.pickupOtp,
      });
    } catch (e) {
      setBookingMsg({ type: 'err', text: e instanceof Error ? e.message : 'Could not place order.' });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <>
      <Navbar />
      <main className="flex-1">
        <div className="bangya-container py-8 sm:py-12">
          <Link
            href="/#nearby"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to nearby kitchens
          </Link>

          {bookingMsg && (
            <div
              className={`mt-5 rounded-2xl border p-4 text-sm ${
                bookingMsg.type === 'ok'
                  ? 'border-sage-600/40 bg-sage-50 text-sage-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">{bookingMsg.text}</p>
                    {bookingMsg.otp && (
                      <p className="mt-1 font-mono text-xs">
                        First Meal Single-Use Pickup OTP: <strong>{bookingMsg.otp}</strong>
                      </p>
                    )}
                  </div>
                </div>
                {bookingMsg.type === 'ok' && (
                  <Link
                    href="/dashboard"
                    className="rounded-xl bg-ink px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    Open My Meals
                  </Link>
                )}
              </div>
            </div>
          )}

          {isError ? (
            <div className="mt-8">
              <ErrorState
                title="Could not load kitchen details"
                message={error instanceof Error ? error.message : 'This kitchen may not be active.'}
                onRetry={() => void refetch()}
              />
            </div>
          ) : isLoading || !kitchen ? (
            <div
              className="mt-8 flex h-80 items-center justify-center rounded-3xl border border-line bg-sand/70 text-sm font-medium text-ink-soft animate-pulse"
              aria-busy="true"
            >
              Loading kitchen profile and daily menu…
            </div>
          ) : (
            <div className="mt-6 space-y-10">
              {/* Hero Card */}
              <section className="overflow-hidden rounded-3xl border border-line bg-surface shadow-warm">
                <div className="grid lg:grid-cols-12">
                  <div className="lg:col-span-5 bg-sand">
                    <img
                      src={kitchen.coverImageUrl ?? '/images/hero-thali.jpg'}
                      alt={kitchen.name}
                      className="h-full min-h-[260px] w-full object-cover"
                    />
                  </div>
                  <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {kitchen.fssaiVerified && (
                          <Badge variant="sage">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            FSSAI &amp; KYC Verified
                          </Badge>
                        )}
                        <Badge variant="turmeric">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          {kitchen.avgRating.toFixed(1)} ({kitchen.reviewCount} reviews)
                        </Badge>
                        {kitchen.hygieneScore && (
                          <Badge variant="neutral">Hygiene {kitchen.hygieneScore.toFixed(1)}/5</Badge>
                        )}
                      </div>

                      <h1 className="mt-4 font-display text-3xl font-bold text-ink sm:text-4xl">
                        {kitchen.name}
                      </h1>
                      <p className="mt-1 text-sm font-medium text-brand-700">
                        Cooked fresh by {kitchen.partnerProfile.user.fullName}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
                        {kitchen.description}
                      </p>
                    </div>

                    <div className="mt-6 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
                      <div className="flex items-start gap-2.5 text-sm">
                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                        <div>
                          <p className="font-semibold text-ink">Self-Pickup Counter</p>
                          <p className="text-xs text-ink-muted">
                            {kitchen.addressLine}, {kitchen.locality} {kitchen.pincode}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-start gap-2.5 text-sm">
                        <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
                        <div>
                          <p className="font-semibold text-ink">Verification Required</p>
                          <p className="text-xs text-ink-muted">
                            {kitchen.pickupInstructions ?? 'Present single-use OTP/QR at pickup.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Meal Slots & Real Atomic Subscription Checkout */}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-ink">
                      15-Day &amp; Monthly Subscriptions
                    </h2>
                    <p className="mt-1 text-sm text-ink-muted">
                      Zero delivery fee. Atomic daily capacity booking &amp; automatic calendar sync.
                    </p>
                  </div>
                  <Badge variant={payConfig?.checkoutMode === 'razorpay' ? 'sage' : 'turmeric'}>
                    {payConfig?.checkoutMode === 'razorpay'
                      ? 'Razorpay Configured'
                      : 'TEST MODE · No Real Card Charged'}
                  </Badge>
                </div>

                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  {kitchen.mealSlots.map((slot) => (
                    <div
                      key={slot.id}
                      className="rounded-2xl border border-line bg-surface p-6 shadow-warm flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between">
                          <div>
                            <Badge variant="brand">{slot.type.replace('_', ' ')}</Badge>
                            <h3 className="mt-2 font-display text-xl font-bold text-ink">
                              {slot.label}
                            </h3>
                          </div>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
                            <Clock className="h-3.5 w-3.5 text-brand-600" />
                            {slot.pickupWindowStart}–{slot.pickupWindowEnd}
                          </span>
                        </div>

                        <div className="mt-5 grid grid-cols-3 gap-3 rounded-xl bg-canvas p-4 text-center">
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-ink-soft">Per Meal</p>
                            <p className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                              {formatINR(slot.pricePerMealPaise)}
                            </p>
                          </div>
                          <div className="border-x border-line">
                            <p className="text-[11px] uppercase tracking-wider text-ink-soft">15-Day</p>
                            <p className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                              {formatINR(slot.fifteenDayPricePaise)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] uppercase tracking-wider text-ink-soft">Monthly</p>
                            <p className="mt-1 font-display text-lg font-bold text-brand-700 tabular-nums">
                              {formatINR(slot.monthlyPricePaise)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-2 gap-2.5">
                        <Button
                          variant="outline"
                          size="sm"
                          loading={busyKey === `${slot.id}-FIFTEEN_DAY`}
                          onClick={() => void handleSubscribe(slot.id, 'FIFTEEN_DAY')}
                        >
                          Start 15-Day Plan
                        </Button>
                        <Button
                          size="sm"
                          loading={busyKey === `${slot.id}-MONTHLY`}
                          onClick={() => void handleSubscribe(slot.id, 'MONTHLY')}
                        >
                          Start Monthly Plan
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* 360° 3D Food Presentation */}
              <section className="grid gap-6 lg:grid-cols-12 items-center">
                <div className="lg:col-span-7">
                  <FoodViewer3D
                    accent={kitchen.cuisineTags.some((t) => /south/i.test(t)) ? 'south' : 'thali'}
                    title={`${kitchen.name} — Interactive 360° Thali`}
                    heightClass="h-[280px]"
                  />
                </div>
                <div className="lg:col-span-5 rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-3">
                  <Badge variant="brand">
                    <Box className="h-3.5 w-3.5" /> Interactive 3D Preview
                  </Badge>
                  <h3 className="font-display text-xl font-bold text-ink">
                    See Your Home Meal &amp; Kitchen in 3D
                  </h3>
                  <p className="text-sm text-ink-muted">
                    Drag to rotate 360°, toggle warm steam particles, and explore our full interactive home kitchen layout.
                  </p>
                  <Link
                    href="/explore-3d"
                    className="inline-flex rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    Open Full 3D Kitchen Walkthrough
                  </Link>
                </div>
              </section>

              {/* Menu, Ingredients & One-Time Ordering */}
              <section>
                <h2 className="font-display text-2xl font-bold text-ink">
                  Menu, Ingredients &amp; One-Time Orders
                </h2>
                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  {kitchen.menuItems.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-warm sm:flex-row"
                    >
                      <div className="h-44 w-full shrink-0 bg-sand sm:h-auto sm:w-36">
                        <img
                          src={item.imageUrl ?? '/images/north-tiffin.jpg'}
                          alt={item.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <DietDot dietType={item.dietType} />
                            {!item.isAvailable ? (
                              <Badge variant="neutral">Unavailable Today</Badge>
                            ) : item.isSundaySpecial ? (
                              <Badge variant="turmeric">Sunday Special</Badge>
                            ) : null}
                          </div>
                          <h3 className="mt-2 font-display text-base font-bold text-ink">{item.name}</h3>
                          <p className="mt-1 text-xs text-ink-muted">{item.description}</p>
                          {item.allergens.length > 0 && (
                            <p className="mt-2 flex items-center gap-1 text-[11px] font-medium text-amber-800">
                              <AlertTriangle className="h-3 w-3" /> Allergens: {item.allergens.join(', ')}
                            </p>
                          )}
                        </div>
                        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                          <span className="font-display text-base font-bold text-ink tabular-nums">
                            {formatINR(item.pricePaise)}
                          </span>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!item.isAvailable}
                            loading={busyKey === `item-${item.id}`}
                            leftIcon={<ShoppingBag className="h-3.5 w-3.5" />}
                            onClick={() => void handleOrderItem(item)}
                          >
                            Order Now
                          </Button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
