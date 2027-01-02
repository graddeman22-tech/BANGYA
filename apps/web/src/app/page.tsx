'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import {
  MapPin,
  ShieldCheck,
  QrCode,
  Sparkles,
  ArrowRight,
  LocateFixed,
  ChefHat,
  CheckCircle2,
  Clock,
  Box,
  Mic,
  Image as ImageIcon,
  Rotate3d,
} from 'lucide-react';
import { BANGYA_CONSTANTS } from '@bangya/shared';
import {
  apiRequest,
  type DiscoveryResponse,
  type PlatformSummary,
} from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { KitchenCard } from '@/components/kitchen/KitchenCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, KitchenCardSkeleton } from '@/components/ui/States';
import { KineticHeadline } from '@/components/motion/KineticHeadline';
import { MagneticWrap } from '@/components/motion/MagneticWrap';
import { SpotlightCard } from '@/components/motion/SpotlightCard';
import { MarqueeStrip } from '@/components/motion/MarqueeStrip';
import { HairlineFigure, type BangyaHairlineName } from '@/components/motion/HairlineFigure';

const HeroThali3D = dynamic(
  () => import('@/components/motion/HeroThali3D').then((m) => m.HeroThali3D),
  {
    ssr: false,
    loading: () => (
      <div className="relative mx-auto max-w-xl overflow-hidden rounded-[28px] border border-line bg-surface p-2 shadow-warm-lg">
        <img
          src="/images/hero-thali.jpg"
          alt="Freshly prepared home-style Indian thali on a linen table"
          className="aspect-[4/3] w-full rounded-[20px] object-cover"
        />
      </div>
    ),
  }
);

const SLOT_FILTERS = [
  { key: 'ALL', label: 'All meals' },
  { key: 'BREAKFAST', label: 'Breakfast' },
  { key: 'LUNCH', label: 'Lunch' },
  { key: 'DINNER', label: 'Dinner' },
] as const;

const revealEase = [0.22, 1, 0.36, 1] as const;

export default function HomePage() {
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string }>({
    lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
    lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
    label: BANGYA_CONSTANTS.PILOT_LOCALITY.name,
  });
  const [slotFilter, setSlotFilter] = useState<(typeof SLOT_FILTERS)[number]['key']>('ALL');
  const [dietFilter, setDietFilter] = useState<'ALL' | 'VEG' | 'JAIN'>('ALL');
  const [sundayOnly, setSundayOnly] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geoNotice, setGeoNotice] = useState<string | null>(null);
  const [heroMode, setHeroMode] = useState<'3d' | 'photo'>('3d');

  const summaryQuery = useQuery({
    queryKey: ['platform-summary'],
    queryFn: () => apiRequest<PlatformSummary>('/kitchens/platform-summary'),
  });

  const discoveryQuery = useQuery({
    queryKey: ['discover-kitchens', coords.lat, coords.lng, slotFilter, dietFilter, sundayOnly],
    queryFn: () => {
      const params = new URLSearchParams({
        lat: String(coords.lat),
        lng: String(coords.lng),
      });
      if (slotFilter !== 'ALL') params.set('slotType', slotFilter);
      if (dietFilter !== 'ALL') params.set('dietType', dietFilter);
      if (sundayOnly) params.set('sundaySpecialOnly', 'true');
      return apiRequest<DiscoveryResponse>(`/kitchens/discover?${params.toString()}`);
    },
  });

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setGeoNotice('Geolocation is not supported by your browser. Showing Koramangala pilot locality.');
      return;
    }
    setLocating(true);
    setGeoNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
          label: 'Your live GPS location',
        });
        setLocating(false);
      },
      () => {
        setGeoNotice('Location access denied. Keeping Koramangala 4th Block pilot locality.');
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const resetToPilot = () => {
    setGeoNotice(null);
    setCoords({
      lat: BANGYA_CONSTANTS.PILOT_LOCALITY.lat,
      lng: BANGYA_CONSTANTS.PILOT_LOCALITY.lng,
      label: BANGYA_CONSTANTS.PILOT_LOCALITY.name,
    });
  };

  const summary = summaryQuery.data;

  return (
    <>
      <Navbar />

      <main className="flex-1 overflow-x-clip">
        {/* ─────────── Cinematic 3D Hero Section ─────────── */}
        <section className="relative bg-warm-radial overflow-hidden">
          <div className="bangya-container grid gap-10 py-12 lg:grid-cols-12 lg:items-center lg:py-14">
            <div className="lg:col-span-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: revealEase }}
                className="inline-flex items-center gap-2 rounded-full border border-brand-200/80 bg-surface/85 px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-700 shadow-sm backdrop-blur"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-sage-600 animate-pulse" />
                Ghar Jaisa Khana, Har Roz
              </motion.div>

              <KineticHeadline
                text="Fresh home-cooked meals, a short walk away."
                className="mt-4 font-display text-4xl font-bold leading-[1.06] text-ink sm:text-5xl lg:text-[56px]"
                delay={0.08}
              />

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.34, ease: revealEase }}
                className="mt-5 max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg"
              >
                Subscribe to verified home kitchens strictly within <strong>1 KM</strong> of where
                you live or work. Collect hot, hygienic meals directly with OTP/QR—no delivery
                riders, no surge pricing, zero delivery fees.
              </motion.p>

              {/* Location & Action Controls */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.46, ease: revealEase }}
                className="mt-7 flex flex-col gap-3 rounded-2xl border border-line bg-surface/95 p-3 shadow-warm backdrop-blur sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-2.5 px-2 py-1">
                  <MapPin className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                      Pickup Locality (1 KM Radius)
                    </p>
                    <p className="truncate text-sm font-semibold text-ink">{coords.label}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUseMyLocation}
                    loading={locating}
                    leftIcon={<LocateFixed className="h-4 w-4" />}
                  >
                    Detect
                  </Button>
                  <MagneticWrap strength={0.18}>
                    <a
                      href="#nearby"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700"
                    >
                      Explore
                      <ArrowRight className="h-4 w-4" />
                    </a>
                  </MagneticWrap>
                </div>
              </motion.div>
              {geoNotice && (
                <p className="mt-2.5 text-xs font-medium text-turmeric-700">{geoNotice}</p>
              )}

              {/* Live DB-backed Trust Stats */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.6 }}
                className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-6 sm:max-w-lg"
              >
                <div>
                  <p className="font-display text-2xl font-bold text-ink tabular-nums">
                    {summary ? `${summary.maxRadiusMeters / 1000} km` : '1 km'}
                  </p>
                  <p className="text-xs text-ink-soft">Strict PostGIS radius</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-ink tabular-nums">
                    {summary ? summary.approvedKitchens : '—'}
                  </p>
                  <p className="text-xs text-ink-soft">Verified kitchens live</p>
                </div>
                <div>
                  <p className="font-display text-2xl font-bold text-sage-700 tabular-nums">₹0</p>
                  <p className="text-xs text-ink-soft">Delivery fee forever</p>
                </div>
              </motion.div>
            </div>

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.2, ease: revealEase }}
              className="lg:col-span-6 relative"
            >
              {heroMode === '3d' ? (
                <HeroThali3D />
              ) : (
                <div className="relative mx-auto max-w-xl overflow-hidden rounded-[28px] border border-line bg-surface p-2 shadow-warm-lg">
                  <img
                    src="/images/hero-thali.jpg"
                    alt="Freshly prepared home-style Indian thali on a linen table"
                    className="aspect-[4/3] w-full rounded-[22px] object-cover"
                  />
                </div>
              )}

              {/* Sleek 3D / Photo Switcher */}
              <div className="mt-3 flex justify-center">
                <div className="inline-flex items-center gap-1 rounded-full border border-line bg-surface/95 p-1 shadow-sm backdrop-blur">
                  <button
                    type="button"
                    onClick={() => setHeroMode('3d')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      heroMode === '3d' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Rotate3d className="h-3.5 w-3.5" /> Interactive 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroMode('photo')}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      heroMode === 'photo' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Studio Photo
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 sm:mt-4 sm:mx-auto sm:max-w-lg lg:mx-0 lg:max-w-[440px]">
                <div className="rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-warm backdrop-blur-md">
                  <div className="flex items-center gap-2 text-xs font-semibold text-sage-700">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    KYC &amp; FSSAI Checked
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Every kitchen verified before approval
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-surface/95 px-4 py-3 shadow-warm backdrop-blur-md">
                  <div className="flex items-center gap-2 text-xs font-semibold text-brand-700">
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    OTP / QR Handover
                  </div>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Single-use code confirms every pickup
                  </p>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ─────────── Infinite Trust Marquee (Magic UI inspired) ─────────── */}
        <MarqueeStrip />

        {/* ─────────── Live 1 KM Kitchen Discovery ─────────── */}
        <section id="nearby" className="bangya-container py-16 sm:py-20">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.55, ease: revealEase }}
            className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between"
          >
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                Live Discovery · PostGIS Enforced
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
                Home kitchens within 1 KM
              </h2>
              <p className="mt-2 text-sm text-ink-muted sm:text-base">
                Showing verified kitchens near <span className="font-semibold text-ink">{coords.label}</span>.
                Kitchens farther than 1,000 meters are automatically excluded on the server.
              </p>
            </div>
            {coords.label !== BANGYA_CONSTANTS.PILOT_LOCALITY.name && (
              <Button variant="outline" size="sm" onClick={resetToPilot}>
                Switch to Koramangala pilot
              </Button>
            )}
          </motion.div>

          {/* Filter Toolbar */}
          <div className="mt-7 flex flex-wrap items-center gap-2">
            {SLOT_FILTERS.map((sf) => (
              <button
                key={sf.key}
                type="button"
                aria-pressed={slotFilter === sf.key}
                onClick={() => setSlotFilter(sf.key)}
                className={`h-9 rounded-full px-4 text-sm font-semibold transition-all ${
                  slotFilter === sf.key
                    ? 'bg-ink text-white shadow-sm'
                    : 'border border-line bg-surface text-ink-muted hover:border-brand-300 hover:text-ink'
                }`}
              >
                {sf.label}
              </button>
            ))}

            <div className="mx-1 hidden h-5 w-px bg-line sm:block" />

            {(['ALL', 'VEG', 'JAIN'] as const).map((diet) => (
              <button
                key={diet}
                type="button"
                aria-pressed={dietFilter === diet}
                onClick={() => setDietFilter(diet)}
                className={`h-9 rounded-full px-3.5 text-sm font-medium transition-all ${
                  dietFilter === diet
                    ? 'bg-sage-700 text-white shadow-sm'
                    : 'border border-line bg-surface text-ink-muted hover:bg-sand'
                }`}
              >
                {diet === 'ALL' ? 'All diets' : diet === 'VEG' ? 'Pure Veg' : 'Jain Friendly'}
              </button>
            ))}

            <button
              type="button"
              aria-pressed={sundayOnly}
              onClick={() => setSundayOnly((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-all ${
                sundayOnly
                  ? 'bg-turmeric-700 text-white shadow-sm'
                  : 'border border-turmeric-100 bg-turmeric-50 text-turmeric-700 hover:bg-turmeric-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Sunday Special
            </button>
          </div>

          {/* Results Grid */}
          <div className="mt-8">
            {discoveryQuery.isLoading ? (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                <KitchenCardSkeleton />
                <KitchenCardSkeleton />
                <KitchenCardSkeleton />
              </div>
            ) : discoveryQuery.isError ? (
              <ErrorState
                title="Could not load nearby kitchens"
                message={
                  discoveryQuery.error instanceof Error
                    ? discoveryQuery.error.message
                    : 'Ensure the BANGYA API server is running and connected to PostGIS.'
                }
                onRetry={() => void discoveryQuery.refetch()}
              />
            ) : discoveryQuery.data && discoveryQuery.data.kitchens.length > 0 ? (
              <>
                <div className="mb-4 flex items-center justify-between text-xs font-medium text-ink-soft">
                  <span>
                    Found <strong className="text-ink tabular-nums">{discoveryQuery.data.total}</strong>{' '}
                    verified {discoveryQuery.data.total === 1 ? 'kitchen' : 'kitchens'} inside{' '}
                    {discoveryQuery.data.maxRadiusMeters} m
                  </span>
                  <span className="hidden sm:inline">Sorted by walking distance</span>
                </div>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {discoveryQuery.data.kitchens.map((kitchen, idx) => (
                    <motion.div
                      key={kitchen.id}
                      initial={{ opacity: 0, y: 20 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.12 }}
                      transition={{ duration: 0.48, delay: Math.min(idx * 0.07, 0.25), ease: revealEase }}
                      className="h-full"
                    >
                      <KitchenCard kitchen={kitchen} />
                    </motion.div>
                  ))}
                </div>
              </>
            ) : (
              <EmptyState
                title="No verified kitchens within 1 KM here yet"
                description="BANGYA strictly enforces a 1 KM walking radius so your food stays hot and fresh. Try clearing your filters or explore our active pilot locality in Koramangala 4th Block."
                action={
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button variant="primary" onClick={resetToPilot}>
                      View Koramangala Pilot
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setSlotFilter('ALL');
                        setDietFilter('ALL');
                        setSundayOnly(false);
                      }}
                    >
                      Clear filters
                    </Button>
                  </div>
                }
              />
            )}
          </div>
        </section>

        {/* ─────────── Interactive Experience Bento (3D Tour, Voice AI, Founder) ─────────── */}
        <section className="border-t border-line bg-surface py-16 sm:py-20">
          <div className="bangya-container">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, ease: revealEase }}
              className="max-w-2xl"
            >
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                Built Beyond Ordinary Delivery Apps
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
                Explore kitchens in 3D, talk to your AI &amp; meet our founder
              </h2>
            </motion.div>

            <div className="mt-10 grid gap-5 lg:grid-cols-12">
              {/* 3D Kitchen Walkthrough Tile */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, ease: revealEase }}
                className="lg:col-span-5"
              >
                <SpotlightCard
                  className="h-full rounded-3xl border border-line bg-gradient-to-br from-[#fbf6ec] to-[#f2e6d3] p-7 shadow-warm"
                  spotlightColor="rgba(217, 119, 6, 0.16)"
                >
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <Badge variant="brand">
                        <Box className="h-3.5 w-3.5" /> Interactive Three.js WebGL
                      </Badge>
                      <h3 className="mt-4 font-display text-2xl font-bold text-ink">
                        3D Kitchen Walkthrough &amp; 360° Food
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                        Orbit a hygienic home kitchen layout, inspect the stove and OTP pickup counter,
                        and spin steaming signature dishes 360° right in your browser.
                      </p>
                    </div>
                    <Link
                      href="/explore-3d"
                      className="mt-6 inline-flex w-fit items-center gap-2 rounded-xl bg-ink px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
                    >
                      Launch 3D Tour <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </SpotlightCard>
              </motion.div>

              {/* Voice AI Holographic Companion Tile */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: 0.08, ease: revealEase }}
                className="lg:col-span-4"
              >
                <SpotlightCard
                  className="h-full rounded-3xl border border-violet-500/30 bg-gradient-to-br from-[#120826] via-[#1c0c3b] to-[#0c1029] p-7 text-white shadow-warm-lg"
                  spotlightColor="rgba(167, 139, 250, 0.24)"
                >
                  <div className="flex h-full flex-col justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/20 px-3 py-1 text-[11px] font-bold text-violet-200">
                        <Mic className="h-3 w-3 text-sky-300" /> Hindi &amp; English Voice AI
                      </span>
                      <h3 className="mt-4 font-display text-2xl font-bold text-white">
                        BANGYA 3D AI Companion
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-violet-200/85">
                        Ask &ldquo;Mera khana ready hua kya?&rdquo; or let home chefs mark orders ready
                        hands-free with calendar sync and confirmation safety.
                      </p>
                    </div>
                    <Link
                      href="/ai"
                      className="mt-6 inline-flex w-fit items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 to-sky-500 px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-95"
                    >
                      Open BANGYA AI <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </SpotlightCard>
              </motion.div>

              {/* Founder Story Tile */}
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.5, delay: 0.16, ease: revealEase }}
                className="lg:col-span-3"
              >
                <SpotlightCard
                  className="h-full rounded-3xl border border-line bg-canvas p-6 shadow-warm"
                  spotlightColor="rgba(21, 128, 61, 0.12)"
                >
                  <div className="flex h-full flex-col items-center justify-between text-center">
                    <div>
                      <div className="mx-auto h-20 w-20 overflow-hidden rounded-full border-2 border-brand-200 shadow-md">
                        <img
                          src="/images/founder-brijesh.jpg"
                          alt="Brijesh Bhardwaj, Founder and CEO of BANGYA"
                          className="h-full w-full object-cover object-top"
                        />
                      </div>
                      <h3 className="mt-4 font-display text-lg font-bold text-ink">
                        Brijesh Bhardwaj
                      </h3>
                      <p className="text-xs font-semibold text-brand-700">Founder &amp; CEO</p>
                      <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                        Built around a simple belief: everyone away from home deserves fresh, honest
                        ghar-jaisa food.
                      </p>
                    </div>
                    <Link
                      href="/our-story"
                      className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-ink hover:text-brand-700"
                    >
                      Read Our Story <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </SpotlightCard>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ─────────── How It Works ─────────── */}
        <section id="how-it-works" className="border-y border-line bg-canvas py-16 sm:py-20">
          <div className="bangya-container">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, ease: revealEase }}
              className="max-w-2xl"
            >
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                Simple Self-Pickup Model
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
                From a neighbor&rsquo;s stove to your tiffin in 4 steps
              </h2>
            </motion.div>

            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {([
                {
                  step: '01',
                  figure: 'terrain',
                  title: 'Discover within 1 KM',
                  body: 'Pick your PG, hostel, or office address. We only show approved kitchens within walking distance.',
                  label: 'Interactive 1 KM PostGIS discovery terrain diagram',
                },
                {
                  step: '02',
                  figure: 'basket',
                  title: 'Pick 15-day or monthly',
                  body: 'Compare daily home menus, allergens, pickup windows, and real available seat capacity before paying.',
                  label: 'Interactive meal subscription basket diagram',
                },
                {
                  step: '03',
                  figure: 'padlock',
                  title: 'Pay securely upfront',
                  body: 'Payments are verified server-side through signed gateway webhooks—transparent receipts and pause rules.',
                  label: 'Interactive payment verification padlock diagram',
                },
                {
                  step: '04',
                  figure: 'lockers',
                  title: 'Walk in & show OTP/QR',
                  body: 'Collect your freshly packed meal directly from the kitchen using your single-use pickup confirmation code.',
                  label: 'Interactive OTP/QR pickup counter locker diagram',
                },
              ] as Array<{
                step: string;
                figure: BangyaHairlineName;
                title: string;
                body: string;
                label: string;
              }>).map((item, idx) => (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 22 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.48, delay: idx * 0.08, ease: revealEase }}
                >
                  <SpotlightCard className="flex h-full flex-col rounded-2xl border border-line bg-surface p-5 transition-colors hover:border-brand-200 shadow-warm">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-brand-700">
                        Step {item.step}
                      </span>
                      <span className="text-[10px] font-medium text-ink-soft">
                        Hover to interact
                      </span>
                    </div>
                    <div className="mt-3 overflow-hidden rounded-xl border border-line/60 bg-canvas p-2">
                      <HairlineFigure
                        name={item.figure}
                        plateColor="#fbf9f6"
                        intensity={0.65}
                        label={item.label}
                      />
                    </div>
                    <h3 className="mt-4 font-display text-xl font-semibold text-ink">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">{item.body}</p>
                  </SpotlightCard>
                </motion.div>
              ))}
            </div>
            <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface px-6 py-4 shadow-sm">
              <div>
                <p className="text-sm font-semibold text-ink">
                  Hosting a family dinner or weekend feast?
                </p>
                <p className="text-xs text-ink-muted">
                  Book verified BANGYA home chefs directly with transparent per-head pricing (Model B).
                </p>
              </div>
              <Link
                href="/chefs"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-600"
              >
                Explore Home Chefs <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>

        {/* ─────────── Subscription Plans & Sunday Special ─────────── */}
        <section id="plans" className="bangya-container py-16 sm:py-20">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, ease: revealEase }}
              >
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
                  Predictable Daily Eating
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
                  Built for students, bachelors &amp; busy professionals
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
                  No daily app scrolling, no inflated restaurant prices, no cold food stuck in
                  traffic. Just wholesome home meals reserved with real daily capacity.
                </p>
              </motion.div>

              <div className="grid gap-5 sm:grid-cols-2">
                <SpotlightCard className="flex flex-col rounded-2xl border border-line bg-surface p-6 shadow-warm">
                  <div className="flex h-full flex-col">
                    <Badge variant="neutral" className="w-fit">Flexible Trial</Badge>
                    <h3 className="mt-4 font-display text-2xl font-bold text-ink">15-Day Plan</h3>
                    <p className="mt-1 text-sm text-ink-muted">
                      Great for settling into a new PG or testing a neighbor&rsquo;s kitchen.
                    </p>
                    <ul className="mt-5 space-y-2.5 text-sm text-ink-muted">
                      {[
                        '15 guaranteed fresh home meals',
                        'Single-use daily OTP/QR pickup pass',
                        '₹0 delivery fee & no surge charges',
                        'Clear pause & refund policy',
                      ].map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                    <a
                      href="#nearby"
                      className="mt-6 inline-flex h-10 items-center justify-center rounded-xl border border-line bg-canvas text-sm font-semibold text-ink transition-colors hover:bg-sand"
                    >
                      Compare kitchens
                    </a>
                  </div>
                </SpotlightCard>

                {/* Flagship Monthly Plan with subtle rotating copper border beam */}
                <div className="bangya-beam-border rounded-2xl p-[2px] shadow-warm-lg">
                  <div className="relative z-10 flex h-full flex-col rounded-[14px] bg-surface p-6">
                    <Badge variant="brand" className="w-fit">Best Value</Badge>
                    <h3 className="mt-4 font-display text-2xl font-bold text-ink">Monthly Plan</h3>
                    <p className="mt-1 text-sm text-ink-muted">
                      Consistent ghar-jaisa nutrition every day at the lowest per-meal rate.
                    </p>
                    <ul className="mt-5 space-y-2.5 text-sm text-ink-muted">
                      {[
                        '30 reserved meals with priority capacity',
                        'Rotating homemade menu + allergens listed',
                        'Pause up to 5 days/month (6 PM cutoff)',
                        'Transparent receipts & instant support',
                      ].map((point) => (
                        <li key={point} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                    <a
                      href="#nearby"
                      className="mt-6 inline-flex h-10 items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
                    >
                      Pick your kitchen
                    </a>
                  </div>
                </div>
              </div>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.55, delay: 0.1, ease: revealEase }}
              className="lg:col-span-5"
            >
              <div className="group flex h-full flex-col overflow-hidden rounded-3xl border border-turmeric-100 bg-turmeric-50/70 shadow-warm">
                <div className="overflow-hidden">
                  <img
                    src="/images/sunday-biryani.jpg"
                    alt="Homemade saffron paneer dum biryani in a rustic clay handi"
                    className="aspect-[4/3] w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col p-6">
                  <Badge variant="turmeric" className="w-fit">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Sunday Special
                  </Badge>
                  <h3 className="mt-3 font-display text-2xl font-bold text-ink">
                    Weekend feast, cooked in small batches
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    Verified kitchens publish limited-capacity Sunday Specials—like clay-pot dum
                    biryani, ghee roast, or festive thalis—with their own menu, price, and pickup
                    window.
                  </p>
                  <div className="mt-auto flex items-center gap-2 pt-5 text-xs font-semibold text-turmeric-700">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    {summary
                      ? `${summary.sundaySpecialCount} live Sunday Specials available to browse`
                      : 'Limited slots each week'}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ─────────── Partner Empowerment CTA ─────────── */}
        <section id="partner" className="border-t border-line bg-ink text-white">
          <div className="bangya-container grid gap-10 py-16 lg:grid-cols-12 lg:items-center lg:py-20">
            <motion.div
              initial={{ opacity: 0, x: -18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, ease: revealEase }}
              className="lg:col-span-6"
            >
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-300">
                For Home Chefs &amp; Homemakers
              </p>
              <h2 className="mt-3 font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                Turn your home kitchen into a respected weekly income.
              </h2>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-stone-300">
                Cook fixed daily quantities with zero food waste. You control your menu, meal slots,
                and capacity—we handle subscriber payments, OTP/QR pickup tracking, and transparent
                weekly bank settlements.
              </p>
              <ul className="mt-6 space-y-2.5 text-sm text-stone-200">
                {[
                  'Guaranteed subscriber counts before you light the stove',
                  'No delivery fleet hassle—neighbors collect right from your counter',
                  'Clear ledger showing gross sales, commission & weekly payouts',
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <MagneticWrap strength={0.16}>
                  <Link
                    href="/register?role=PARTNER"
                    className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-500"
                  >
                    <ChefHat className="h-4 w-4" aria-hidden="true" />
                    Apply as a Kitchen Partner
                  </Link>
                </MagneticWrap>
                <Link
                  href="/login"
                  className="inline-flex h-12 items-center rounded-xl border border-stone-700 px-6 text-sm font-semibold text-stone-200 transition-colors hover:bg-stone-800"
                >
                  Partner Sign In
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, delay: 0.1, ease: revealEase }}
              className="lg:col-span-6"
            >
              <div className="group overflow-hidden rounded-3xl border border-stone-800 shadow-2xl">
                <img
                  src="/images/home-chef.jpg"
                  alt="Indian woman home chef rolling fresh rotis in a bright clean kitchen"
                  className="aspect-[16/10] w-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
              </div>
            </motion.div>
          </div>
        </section>
      </main>

      <Footer />
      <MobileBottomNav />
    </>
  );
}
