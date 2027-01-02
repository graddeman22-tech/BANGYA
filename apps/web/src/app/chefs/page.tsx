'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  ChefHat,
  ShieldCheck,
  Star,
  Clock,
  Users,
  CheckCircle2,
  KeyRound,
  AlertTriangle,
  CalendarDays,
  MapPin,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { BANGYA_CONSTANTS, formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorState, EmptyState } from '@/components/ui/States';
import { HairlineFigure } from '@/components/motion/HairlineFigure';
import { SpotlightCard } from '@/components/motion/SpotlightCard';

interface PricingRule {
  id: string;
  dishName: string;
  basePricePaise: number;
  perHeadPricePaise: number | null;
  minHeadcount: number;
  maxHeadcount: number;
  durationHours: number | null;
}

interface ChefEntry {
  id: string;
  fullName: string;
  specialty: string | null;
  yearsExperience: number | null;
  serviceRadiusKm: number;
  bio: string | null;
  hourlyRatePaise: number | null;
  kycVerified: boolean;
  kitchen: {
    id: string;
    slug: string;
    name: string;
    locality: string;
    city: string;
    lat: number;
    lng: number;
    coverImageUrl: string | null;
    avgRating: number;
    reviewCount: number;
    fssaiVerified: boolean;
  } | null;
  pricingRules: PricingRule[];
}

interface ChefDirectoryResponse {
  deliveryEnabled: boolean;
  razorpayConfigured: boolean;
  razorpayMode: string;
  chefs: ChefEntry[];
}

interface ChefBookingRow {
  id: string;
  bookingCode: string;
  serviceDate: string;
  startTime: string;
  endTime: string;
  headcount: number;
  durationHours: number;
  totalPaise: number;
  commissionPaise: number;
  netPayablePaise: number;
  status: string;
  addressLine: string;
  customer: { id: string; fullName: string };
  chefProfile: { id: string; userId: string; specialty: string | null; user: { fullName: string } };
  dishPricingRule: { id: string; dishName: string } | null;
  kitchen: { id: string; name: string; slug: string; locality: string } | null;
  payment: { id: string; reference: string; status: string; gateway: string; amountPaise: number } | null;
  pickupToken: { id: string; expiresAt: string; usedAt: string | null } | null;
}

function defaultBookingDate() {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 2);
  return d.toISOString().slice(0, 10);
}

export default function ChefsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [selectedChef, setSelectedChef] = useState<ChefEntry | null>(null);
  const [selectedRule, setSelectedRule] = useState<PricingRule | null>(null);
  const [serviceDate, setServiceDate] = useState(defaultBookingDate);
  const [startTime, setStartTime] = useState('17:00');
  const [endTime, setEndTime] = useState('20:00');
  const [headcount, setHeadcount] = useState(4);
  const [durationHours, setDurationHours] = useState(3);
  const [addressLine, setAddressLine] = useState('14th Main Road, Koramangala 4th Block');
  const [landmark, setLandmark] = useState('Near Maharaja Signal');
  const [notes, setNotes] = useState('');
  const [confirmSandbox, setConfirmSandbox] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string; otp?: string } | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  const dirQuery = useQuery({
    queryKey: ['chef-directory'],
    queryFn: () => apiRequest<ChefDirectoryResponse>('/chef/directory'),
  });

  const bookingsQuery = useQuery({
    queryKey: ['chef-bookings', user?.id],
    queryFn: () => apiRequest<ChefBookingRow[]>('/chef/bookings'),
    enabled: Boolean(user),
  });

  const openBooking = (chef: ChefEntry, rule: PricingRule | null) => {
    setFeedback(null);
    setSelectedChef(chef);
    setSelectedRule(rule);
    setHeadcount(rule ? Math.max(rule.minHeadcount, Math.min(4, rule.maxHeadcount)) : 4);
    setDurationHours(rule?.durationHours ?? 3);
  };

  const pricePreview = useMemo(() => {
    if (!selectedChef) return null;
    const basePaise = selectedRule
      ? selectedRule.basePricePaise
      : (selectedChef.hourlyRatePaise ?? 0) * durationHours;
    const perHeadTotalPaise = selectedRule?.perHeadPricePaise
      ? selectedRule.perHeadPricePaise * headcount
      : 0;
    const totalPaise = basePaise + perHeadTotalPaise;
    const commissionPaise = Math.round((totalPaise * BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS) / 10000);
    return {
      basePaise,
      perHeadTotalPaise,
      totalPaise,
      commissionPaise,
      chefNetPaise: totalPaise - commissionPaise,
    };
  }, [selectedChef, selectedRule, headcount, durationHours]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      router.push('/login');
      return;
    }
    if (!selectedChef) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        chefBooking: { bookingCode: string; status: string };
        pickupOtp: string | null;
        message: string;
      }>('/chef/bookings/checkout', {
        method: 'POST',
        body: {
          chefProfileId: selectedChef.id,
          kitchenId: selectedChef.kitchen?.id ?? null,
          dishPricingRuleId: selectedRule?.id ?? null,
          serviceDate,
          startTime,
          endTime,
          headcount,
          durationHours,
          addressLine,
          landmark: landmark || null,
          lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
          lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
          isDelivery: false,
          notes: notes || null,
          confirmTestMode: dirQuery.data?.razorpayConfigured ? false : confirmSandbox,
        },
      });
      setFeedback({
        type: 'ok',
        text: `${res.chefBooking.bookingCode}: ${res.message}`,
        otp: res.pickupOtp ?? undefined,
      });
      setSelectedChef(null);
      setSelectedRule(null);
      setNotes('');
      await qc.invalidateQueries({ queryKey: ['chef-bookings'] });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not complete chef booking.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    setBusyBookingId(id);
    setFeedback(null);
    try {
      await apiRequest(`/chef/bookings/${id}/status`, {
        method: 'PATCH',
        body: { status },
      });
      setFeedback({ type: 'ok', text: `Booking status updated to ${status}.` });
      await qc.invalidateQueries({ queryKey: ['chef-bookings'] });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update booking status.',
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleVerifyOtp = async (id: string) => {
    const otp = (otpInputs[id] ?? '').trim();
    if (!/^\d{6}$/.test(otp)) {
      setFeedback({ type: 'err', text: 'Please enter the exact 6-digit handover OTP.' });
      return;
    }
    setBusyBookingId(id);
    setFeedback(null);
    try {
      await apiRequest(`/chef/bookings/${id}/verify-pickup`, {
        method: 'POST',
        body: { otp },
      });
      setFeedback({ type: 'ok', text: 'OTP verified! Chef booking marked COMPLETED.' });
      setOtpInputs((prev) => ({ ...prev, [id]: '' }));
      await qc.invalidateQueries({ queryKey: ['chef-bookings'] });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Invalid or expired OTP.',
      });
    } finally {
      setBusyBookingId(null);
    }
  };

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-canvas pb-24 md:pb-16">
        {/* Hero Banner with Live-Pointer Hairline Isometric Figure */}
        <section className="border-b border-line bg-warm-radial">
          <div className="bangya-container grid gap-8 py-12 lg:grid-cols-12 lg:items-center lg:py-16">
            <div className="lg:col-span-7">
              <Badge variant="brand">
                <Sparkles className="h-3.5 w-3.5" /> Model B · Verified Home Chefs
              </Badge>
              <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-ink sm:text-5xl">
                Book a trusted home chef for family feasts &amp; meal prep.
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-muted sm:text-base">
                Beyond daily 15-day and monthly tiffin subscriptions, verified BANGYA chefs accept
                scheduled Chef-at-Home bookings with transparent per-head pricing, overlap
                protection, calendar sync, and single-use OTP confirmation.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-medium text-ink-soft">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-sage-700" /> KYC Verified Chefs
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5">
                  <KeyRound className="h-3.5 w-3.5 text-brand-600" /> Single-Use OTP Handover
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-turmeric-700" /> Synced to Both Calendars
                </span>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="mx-auto max-w-sm rounded-3xl border border-line bg-surface p-5 shadow-warm">
                <HairlineFigure
                  name="hub"
                  plateColor="#ffffff"
                  intensity={0.7}
                  label="Interactive isometric network connecting a neighborhood home chef to nearby households"
                />
                <p className="mt-2 text-center text-[11px] font-medium text-ink-soft">
                  Move pointer across the diagram · Interactive isometric network
                </p>
              </div>
            </div>
          </div>
        </section>

        <div className="bangya-container mt-10 space-y-12">
          {/* Status Notice */}
          {dirQuery.data && !dirQuery.data.razorpayConfigured && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
              <div>
                <p className="font-semibold">
                  Sandbox Checkout Mode{' '}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                    TEST_MODE
                  </code>
                </p>
                <p className="mt-0.5 text-amber-800/90">
                  Live Razorpay credentials are not configured on this server. Bookings explicitly
                  confirmed below run in simulated test mode — no real card or UPI account is
                  charged.
                </p>
              </div>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-2xl border p-4 text-sm ${
                feedback.type === 'ok'
                  ? 'border-sage-600/35 bg-sage-50 text-sage-900'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">{feedback.text}</p>
                    {feedback.otp && (
                      <p className="mt-1 font-mono text-xs">
                        Single-Use 6-Digit Handover OTP: <strong>{feedback.otp}</strong>
                      </p>
                    )}
                  </div>
                </div>
                <Link
                  href="/dashboard"
                  className="rounded-xl bg-ink px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Open Calendar
                </Link>
              </div>
            </div>
          )}

          {/* Available Chefs Directory */}
          <section>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                  Live Directory · PostgreSQL Backed
                </p>
                <h2 className="mt-1.5 font-display text-2xl font-bold text-ink sm:text-3xl">
                  Available Home Chefs
                </h2>
              </div>
              <Link
                href="/#nearby"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                Daily 1 KM tiffin plans <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-6">
              {dirQuery.isLoading ? (
                <div className="grid gap-6 md:grid-cols-2">
                  <div className="h-72 animate-pulse rounded-3xl border border-line bg-sand/70" />
                  <div className="h-72 animate-pulse rounded-3xl border border-line bg-sand/70" />
                </div>
              ) : dirQuery.isError ? (
                <ErrorState
                  title="Could not load home chefs"
                  message={dirQuery.error instanceof Error ? dirQuery.error.message : 'Server error'}
                  onRetry={() => void dirQuery.refetch()}
                />
              ) : !dirQuery.data || dirQuery.data.chefs.length === 0 ? (
                <EmptyState
                  title="No chefs open for private bookings yet"
                  description="Check back soon or subscribe to a daily home kitchen within 1 KM."
                  action={
                    <Link
                      href="/#nearby"
                      className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white"
                    >
                      Explore 1 KM Kitchens
                    </Link>
                  }
                />
              ) : (
                <div className="grid gap-6 lg:grid-cols-2">
                  {dirQuery.data.chefs.map((chef) => (
                    <motion.div
                      key={chef.id}
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <SpotlightCard className="flex h-full flex-col rounded-3xl border border-line bg-surface p-6 shadow-warm">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex items-start gap-4">
                            <div className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-sand">
                              <img
                                src={chef.kitchen?.coverImageUrl ?? '/images/home-chef.jpg'}
                                alt={chef.fullName}
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="font-display text-xl font-bold text-ink">
                                  {chef.fullName}
                                </h3>
                                {chef.kycVerified && (
                                  <Badge variant="sage">
                                    <ShieldCheck className="h-3 w-3" /> Verified
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-0.5 text-sm font-medium text-brand-700">
                                {chef.specialty ?? 'Home-Style Cooking Specialist'}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                                {chef.yearsExperience !== null && (
                                  <span>{chef.yearsExperience} yrs experience</span>
                                )}
                                {chef.kitchen && (
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="h-3.5 w-3.5" /> {chef.kitchen.locality}
                                  </span>
                                )}
                                {chef.kitchen && (
                                  <span className="inline-flex items-center gap-1 text-turmeric-700 font-semibold">
                                    <Star className="h-3.5 w-3.5 fill-current" />
                                    {chef.kitchen.avgRating.toFixed(1)} ({chef.kitchen.reviewCount})
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          {chef.hourlyRatePaise !== null && (
                            <div className="rounded-xl bg-sand px-3 py-2 text-right">
                              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                                Base rate
                              </p>
                              <p className="font-display text-lg font-bold text-ink tabular-nums">
                                {formatINR(chef.hourlyRatePaise)}
                                <span className="font-sans text-xs font-medium text-ink-soft">/hr</span>
                              </p>
                            </div>
                          )}
                        </div>

                        {chef.bio && (
                          <p className="mt-4 text-sm leading-relaxed text-ink-muted">{chef.bio}</p>
                        )}

                        {chef.pricingRules.length > 0 && (
                          <div className="mt-5 space-y-2.5 border-t border-line pt-4">
                            <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                              Curated Dish Packages
                            </p>
                            {chef.pricingRules.map((rule) => (
                              <div
                                key={rule.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-canvas p-3.5"
                              >
                                <div>
                                  <p className="text-sm font-semibold text-ink">{rule.dishName}</p>
                                  <p className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-ink-soft tabular-nums">
                                    <span>Base {formatINR(rule.basePricePaise)}</span>
                                    {rule.perHeadPricePaise !== null && (
                                      <span>+ {formatINR(rule.perHeadPricePaise)}/person</span>
                                    )}
                                    <span className="inline-flex items-center gap-1">
                                      <Users className="h-3 w-3" /> {rule.minHeadcount}–{rule.maxHeadcount}
                                    </span>
                                    {rule.durationHours && (
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3 w-3" /> {rule.durationHours}h
                                      </span>
                                    )}
                                  </p>
                                </div>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => openBooking(chef, rule)}
                                >
                                  Book Package
                                </Button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-2">
                          {chef.kitchen ? (
                            <Link
                              href={`/kitchens/${chef.kitchen.slug}`}
                              className="text-xs font-semibold text-ink-muted hover:text-brand-700"
                            >
                              View {chef.kitchen.name} →
                            </Link>
                          ) : (
                            <span />
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={<ChefHat className="h-4 w-4" />}
                            onClick={() => openBooking(chef, null)}
                          >
                            Custom Hourly Booking
                          </Button>
                        </div>
                      </SpotlightCard>
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Interactive Booking Form Panel */}
          {selectedChef && (
            <section className="rounded-3xl border-2 border-brand-200 bg-surface p-6 shadow-warm-lg sm:p-8">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Badge variant="brand">New Chef Booking</Badge>
                  <h2 className="mt-2 font-display text-2xl font-bold text-ink">
                    {selectedRule ? selectedRule.dishName : `Book ${selectedChef.fullName}`}
                  </h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    Chef: <strong>{selectedChef.fullName}</strong> · Self-pickup radius guard active
                    ({BANGYA_CONSTANTS.MAX_DISCOVERY_RADIUS_METERS}m)
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setSelectedChef(null)}>
                  Cancel
                </Button>
              </div>

              <form onSubmit={handleBook} className="mt-6 grid gap-5 md:grid-cols-2">
                <div>
                  <label className="text-xs font-semibold text-ink">Service Date</label>
                  <input
                    type="date"
                    required
                    value={serviceDate}
                    onChange={(e) => setServiceDate(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-ink">Start Time</label>
                    <input
                      type="time"
                      required
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-ink">End Time</label>
                    <input
                      type="time"
                      required
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink">
                    Headcount{' '}
                    {selectedRule && `(${selectedRule.minHeadcount}–${selectedRule.maxHeadcount})`}
                  </label>
                  <input
                    type="number"
                    required
                    min={selectedRule?.minHeadcount ?? 1}
                    max={selectedRule?.maxHeadcount ?? 50}
                    value={headcount}
                    onChange={(e) => setHeadcount(Number(e.target.value))}
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink">Duration (Hours)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={12}
                    value={durationHours}
                    onChange={(e) => setDurationHours(Number(e.target.value))}
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink">Service Address (Pilot Locality)</label>
                  <input
                    type="text"
                    required
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink">Landmark / Notes</label>
                  <input
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Optional landmark"
                    className="mt-1.5 h-10 w-full rounded-xl border border-line bg-canvas px-3 text-sm text-ink"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="text-xs font-semibold text-ink">Dietary Notes &amp; Spice Level</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="E.g. low oil, Jain preparation, no peanuts..."
                    className="mt-1.5 w-full rounded-xl border border-line bg-canvas p-3 text-sm text-ink"
                  />
                </div>

                {pricePreview && (
                  <div className="md:col-span-2 rounded-2xl border border-line bg-canvas p-4">
                    <div className="flex flex-wrap items-center justify-between gap-4 text-sm">
                      <div className="space-y-1 text-ink-muted tabular-nums">
                        <p>Base: {formatINR(pricePreview.basePaise)}</p>
                        {pricePreview.perHeadTotalPaise > 0 && (
                          <p>Per-head ({headcount} guests): {formatINR(pricePreview.perHeadTotalPaise)}</p>
                        )}
                        <p className="text-xs">
                          Transparent split — Platform commission ({BANGYA_CONSTANTS.DEFAULT_COMMISSION_BPS / 100}%):{' '}
                          {formatINR(pricePreview.commissionPaise)} · Chef receives:{' '}
                          {formatINR(pricePreview.chefNetPaise)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold uppercase tracking-wider text-ink-soft">
                          Total Payable
                        </p>
                        <p className="font-display text-3xl font-bold text-ink tabular-nums">
                          {formatINR(pricePreview.totalPaise)}
                        </p>
                      </div>
                    </div>

                    {!dirQuery.data?.razorpayConfigured && (
                      <label className="mt-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
                        <input
                          type="checkbox"
                          checked={confirmSandbox}
                          onChange={(e) => setConfirmSandbox(e.target.checked)}
                          className="h-4 w-4 rounded accent-brand-600"
                        />
                        Confirm simulated TEST_MODE booking (Razorpay keys not configured; zero real charge)
                      </label>
                    )}

                    <div className="mt-4 flex flex-wrap justify-end gap-3">
                      <Button type="button" variant="outline" onClick={() => setSelectedChef(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary" loading={submitting}>
                        {user ? 'Confirm Chef Booking' : 'Log in to Book'}
                      </Button>
                    </div>
                  </div>
                )}
              </form>
            </section>
          )}

          {/* Signed-in User's Chef Bookings */}
          {user && (
            <section>
              <h2 className="font-display text-2xl font-bold text-ink">
                Your Chef Bookings
              </h2>
              <p className="mt-1 text-sm text-ink-muted">
                Scoped securely to your account ({user.role}). Assigned chefs can advance prep status and
                verify your single-use 6-digit OTP on completion.
              </p>

              <div className="mt-5 space-y-4">
                {bookingsQuery.isLoading ? (
                  <div className="h-28 animate-pulse rounded-2xl bg-sand" />
                ) : !bookingsQuery.data || bookingsQuery.data.length === 0 ? (
                  <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-muted">
                    No chef-at-home bookings yet. Choose a package above to create your first booking.
                  </div>
                ) : (
                  bookingsQuery.data.map((b) => {
                    const isAssignedChef =
                      b.chefProfile.userId === user.id ||
                      user.role === 'ADMIN' ||
                      user.role === 'SUPER_ADMIN';
                    const isCustomer = b.customer.id === user.id;
                    return (
                      <div
                        key={b.id}
                        className="rounded-2xl border border-line bg-surface p-5 shadow-warm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold text-ink">
                                {b.bookingCode}
                              </span>
                              <Badge
                                variant={
                                  b.status === 'COMPLETED'
                                    ? 'sage'
                                    : b.status === 'CANCELLED'
                                      ? 'neutral'
                                      : 'brand'
                                }
                              >
                                {b.status}
                              </Badge>
                              {b.payment?.gateway === 'razorpay_test_sim' && (
                                <Badge variant="turmeric">TEST_MODE</Badge>
                              )}
                            </div>
                            <p className="mt-2 font-display text-lg font-bold text-ink">
                              {b.dishPricingRule?.dishName ?? `Chef Booking with ${b.chefProfile.user.fullName}`}
                            </p>
                            <p className="mt-1 text-xs text-ink-muted tabular-nums">
                              {b.serviceDate.slice(0, 10)} · {b.startTime}–{b.endTime} · {b.headcount}{' '}
                              guests · {formatINR(b.totalPaise)}
                            </p>
                            <p className="mt-0.5 text-xs text-ink-soft">
                              Customer: {b.customer.fullName} · Chef: {b.chefProfile.user.fullName} ·{' '}
                              {b.addressLine}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isCustomer && !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(b.status) && (
                              <Button
                                size="sm"
                                variant="outline"
                                loading={busyBookingId === b.id}
                                onClick={() => void handleStatusChange(b.id, 'CANCELLED')}
                              >
                                Cancel
                              </Button>
                            )}
                            {isAssignedChef && b.status === 'CONFIRMED' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                loading={busyBookingId === b.id}
                                onClick={() => void handleStatusChange(b.id, 'READY_FOR_PICKUP')}
                              >
                                Mark Ready
                              </Button>
                            )}
                          </div>
                        </div>

                        {isAssignedChef && b.pickupToken && !b.pickupToken.usedAt && b.status !== 'CANCELLED' && (
                          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                            <input
                              type="text"
                              maxLength={6}
                              value={otpInputs[b.id] ?? ''}
                              onChange={(e) =>
                                setOtpInputs((prev) => ({
                                  ...prev,
                                  [b.id]: e.target.value.replace(/\D/g, ''),
                                }))
                              }
                              placeholder="Enter 6-digit OTP"
                              className="h-9 w-40 rounded-xl border border-line bg-canvas px-3 font-mono text-sm tracking-widest text-ink"
                            />
                            <Button
                              size="sm"
                              variant="primary"
                              loading={busyBookingId === b.id}
                              leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                              onClick={() => void handleVerifyOtp(b.id)}
                            >
                              Verify OTP &amp; Complete
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
    </>
  );
}
