'use client';

import React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ShieldCheck,
  Star,
  Clock,
  MapPin,
  Sparkles,
  QrCode,
  AlertTriangle,
} from 'lucide-react';
import { formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge, DietDot } from '@/components/ui/Badge';
import { ErrorState } from '@/components/ui/States';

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
    name: string;
    description: string;
    ingredients: string | null;
    allergens: string[];
    dietType: string;
    pricePaise: number;
    isSundaySpecial: boolean;
    imageUrl: string | null;
  }>;
}

export default function KitchenDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const { data: kitchen, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['kitchen-detail', slug],
    queryFn: () => apiRequest<KitchenDetail>(`/kitchens/${slug}`),
    enabled: Boolean(slug),
    retry: false,
  });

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

              {/* Meal Slots & Pricing */}
              <section>
                <h2 className="font-display text-2xl font-bold text-ink">
                  Subscription Meal Slots
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Zero delivery fee. Full online checkout &amp; atomic capacity booking go live in
                  Phase 2.
                </p>

                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  {kitchen.mealSlots.length > 0 ? (
                    kitchen.mealSlots.map((slot) => (
                      <div
                        key={slot.id}
                        className="rounded-2xl border border-line bg-surface p-6 shadow-warm"
                      >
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

                        <p className="mt-3 text-xs text-ink-soft">
                          Daily capacity: {slot.defaultDailyCapacity} meals · Checkout enabled in Phase 2
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="rounded-2xl border border-dashed border-line bg-surface p-6 text-sm text-ink-muted md:col-span-2">
                      No active subscription meal slots are currently published for this kitchen.
                    </p>
                  )}
                </div>
              </section>

              {/* Sample Menu & Allergens */}
              <section>
                <h2 className="font-display text-2xl font-bold text-ink">
                  Menu, Ingredients &amp; Allergens
                </h2>
                <div className="mt-5 grid gap-5 md:grid-cols-2">
                  {kitchen.menuItems.length === 0 && (
                    <p className="rounded-2xl border border-dashed border-line bg-surface p-6 text-sm text-ink-muted md:col-span-2">
                      Menu items will appear here once published by the kitchen partner.
                    </p>
                  )}
                  {kitchen.menuItems.map((item) => (
                    <article
                      key={item.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-warm sm:flex-row"
                    >
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-44 w-full object-cover sm:h-auto sm:w-44"
                        />
                      )}
                      <div className="flex flex-1 flex-col p-5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <DietDot dietType={item.dietType} />
                            <h3 className="font-display text-lg font-semibold text-ink">
                              {item.name}
                            </h3>
                          </div>
                          <span className="font-display text-base font-bold text-ink tabular-nums">
                            {formatINR(item.pricePaise)}
                          </span>
                        </div>
                        {item.isSundaySpecial && (
                          <Badge variant="turmeric" className="mt-2 w-fit">
                            <Sparkles className="h-3 w-3" />
                            Sunday Special
                          </Badge>
                        )}
                        <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                          {item.description}
                        </p>
                        {item.ingredients && (
                          <p className="mt-3 text-[11px] text-ink-soft">
                            <strong className="text-ink-muted">Ingredients:</strong> {item.ingredients}
                          </p>
                        )}
                        {item.allergens.length > 0 && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-turmeric-700">
                            <AlertTriangle className="h-3 w-3" />
                            Allergens: {item.allergens.join(', ')}
                          </p>
                        )}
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
