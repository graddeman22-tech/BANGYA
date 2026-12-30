'use client';

import React from 'react';
import Link from 'next/link';
import {
  MapPin,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  MessageCircle,
  ChefHat,
  Utensils,
} from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { usePublicConfig } from '@/hooks/usePublicConfig';

export default function OurStoryPage() {
  const { data: config } = usePublicConfig();
  const founderName = config?.founder.name ?? 'Brijesh Bhardwaj';
  const founderTitle = config?.founder.designation ?? 'Founder & CEO';
  const founderPhoto = config?.founder.photoUrl ?? '/images/founder-brijesh.jpg';
  const officeLabel = config?.office.formatted ?? 'New Ashok Nagar, New Delhi – 110096, India';

  return (
    <>
      <Navbar />
      <main className="flex-1">
        {/* Hero / Editorial Intro */}
        <section className="bg-warm-radial border-b border-line/70 py-16 sm:py-22">
          <div className="bangya-container grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">
                Our Story · BANGYA
              </p>
              <h1 className="mt-3 font-display text-4xl font-bold leading-[1.08] text-ink sm:text-5xl">
                Built around a simple belief: good, comforting food should feel like home.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink-muted sm:text-lg">
                BANGYA was created to connect people living away from home—students, bachelors, PG
                residents, and working professionals—with trusted home cooks in their own
                neighborhood, through thoughtful technology and transparent self-pickup.
              </p>
              <div className="mt-6 flex items-center gap-2 text-sm font-medium text-ink-soft">
                <MapPin className="h-4 w-4 text-brand-600" aria-hidden="true" />
                <span>Office: {officeLabel}</span>
              </div>
            </div>

            {/* Premium Circular Founder Portrait — Exact Original Photograph */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="relative rounded-3xl border border-line bg-surface p-8 text-center shadow-warm-lg w-full max-w-sm">
                <div className="mx-auto h-56 w-56 overflow-hidden rounded-full border-4 border-sand shadow-warm ring-2 ring-brand-600/20 bg-sand">
                  <img
                    src={founderPhoto}
                    alt={`${founderName} — ${founderTitle}, BANGYA`}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <h2 className="mt-6 font-display text-2xl font-bold text-ink">{founderName}</h2>
                <p className="mt-1 text-sm font-semibold uppercase tracking-[0.12em] text-brand-700">
                  {founderTitle}
                </p>
                <p className="mt-1 text-xs font-medium text-ink-soft">BANGYA · New Delhi</p>
              </div>
            </div>
          </div>
        </section>

        {/* Founder Message */}
        <section className="bangya-container py-16 sm:py-20">
          <div className="mx-auto max-w-3xl rounded-3xl border border-line bg-surface p-8 sm:p-12 shadow-warm">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
              A Message from Our Founder
            </p>
            <blockquote className="mt-5 font-display text-2xl font-medium leading-relaxed text-ink sm:text-[28px]">
              &ldquo;BANGYA is built around a simple belief: everyone deserves access to fresh,
              comforting, home-style food, even when they live away from home.
            </blockquote>
            <p className="mt-5 text-base leading-relaxed text-ink-muted">
              Our goal is to empower home cooks and connect them with customers through technology,
              trust and convenience.&rdquo;
            </p>
            <div className="mt-7 border-t border-line pt-5 flex items-center justify-between flex-wrap gap-3">
              <div>
                <p className="font-display text-lg font-bold text-ink">{founderName}</p>
                <p className="text-xs font-medium text-ink-soft">
                  {founderTitle}, BANGYA · {officeLabel}
                </p>
              </div>
              {config?.whatsapp.clickToChatUrl && (
                <a
                  href={config.whatsapp.clickToChatUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-ink hover:bg-sand transition-colors"
                >
                  <MessageCircle className="h-4 w-4 text-[#15803d]" />
                  Connect on WhatsApp
                </a>
              )}
            </div>
          </div>
        </section>

        {/* Mission & Vision */}
        <section className="border-y border-line bg-surface py-16 sm:py-20">
          <div className="bangya-container grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-line bg-canvas p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold text-ink">Our Mission</h2>
              <p className="mt-3 text-base leading-relaxed text-ink-muted">
                Making fresh, hygienic and affordable home-style food accessible to people living
                away from home.
              </p>
            </div>

            <div className="rounded-3xl border border-line bg-canvas p-8">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sage-50 text-sage-700">
                <HeartHandshake className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 font-display text-2xl font-bold text-ink">Our Vision</h2>
              <p className="mt-3 text-base leading-relaxed text-ink-muted">
                Building a trusted technology-driven ecosystem connecting customers with local home
                kitchens and creating earning opportunities for home cooks.
              </p>
            </div>
          </div>
        </section>

        {/* Why BANGYA Was Created & Commitments */}
        <section className="bangya-container py-16 sm:py-20 space-y-14">
          <div className="max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">
              Why BANGYA Was Created
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
              Solving an everyday gap with neighborhood simplicity
            </h2>
            <p className="mt-4 text-base leading-relaxed text-ink-muted">
              Students, bachelors, and working professionals moving to new cities often face a
              difficult daily trade-off between expensive restaurant orders, inconsistent mess
              food, and the time it takes to cook from scratch. Meanwhile, skilled home cooks and
              homemakers in the very same neighborhood prepare fresh, balanced meals every day
              without a structured, reliable way to serve local subscribers.
            </p>
            <p className="mt-3 text-base leading-relaxed text-ink-muted">
              BANGYA bridges that gap by keeping everything hyper-local: verified home kitchens
              strictly within a <strong>1 KM radius</strong>, structured 15-day and monthly
              subscriptions, transparent upfront payments, OTP/QR verified self-pickup, and weekly
              bank settlements for kitchen partners.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="rounded-3xl border border-line bg-surface p-8 shadow-warm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Utensils className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-2xl font-bold text-ink">
                  Our Commitment to Customers
                </h3>
              </div>
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-ink-muted">
                {[
                  'Strict 1 KM discovery radius so every meal stays fresh and easy to pick up.',
                  'Clear menu details, ingredients, allergen disclosures, prices, and available capacity before purchasing.',
                  'Self-pickup model with zero delivery fees and single-use OTP/QR handover verification.',
                  'Server-verified payments, transparent cancellation/pause rules, and accessible support via web and WhatsApp.',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage-700" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-3xl border border-line bg-surface p-8 shadow-warm">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-turmeric-50 text-turmeric-700">
                  <ChefHat className="h-5 w-5" aria-hidden="true" />
                </div>
                <h3 className="font-display text-2xl font-bold text-ink">
                  Our Commitment to Home Kitchen Partners
                </h3>
              </div>
              <ul className="mt-5 space-y-3 text-sm leading-relaxed text-ink-muted">
                {[
                  'Structured onboarding and fair KYC/food-compliance verification that builds neighborhood trust.',
                  'Full control over menus, meal slots, pricing, optional Sunday Specials, and daily capacity.',
                  'Predictable daily meal counts before cooking begins—minimizing food waste and uncertainty.',
                  'Transparent earnings ledger with clearly disclosed commission and weekly settlements to verified bank accounts.',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href="/#nearby"
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              Explore Nearby Kitchens
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-12 items-center rounded-xl border border-line bg-surface px-6 text-sm font-semibold text-ink transition-colors hover:bg-sand"
            >
              Contact BANGYA
            </Link>
          </div>
        </section>
      </main>
      <Footer />
      <MobileBottomNav />
    </>
  );
}
