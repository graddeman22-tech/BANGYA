'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { Box, Cpu, Video, ArrowRight, Sparkles } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/Badge';

const KitchenScene3D = dynamic(() => import('@/components/3d/KitchenScene3D').then((m) => m.KitchenScene3D), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-3xl bg-sand" />,
});

const FoodViewer3D = dynamic(() => import('@/components/3d/FoodViewer3D').then((m) => m.FoodViewer3D), {
  ssr: false,
  loading: () => <div className="h-[340px] animate-pulse rounded-2xl bg-sand" />,
});

export default function Explore3DPage() {
  const [dish, setDish] = useState<'thali' | 'biryani' | 'south'>('thali');

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-canvas py-10 sm:py-14">
        <div className="bangya-container space-y-12">
          <section className="max-w-3xl">
            <Badge variant="brand">
              <Box className="h-3.5 w-3.5" /> Three.js WebGL · No GPU Required
            </Badge>
            <h1 className="mt-4 font-display text-3xl font-bold text-ink sm:text-4xl">
              3D Kitchen Walkthrough &amp; 360° Food Showcase
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
              Inspect a hygienic home-kitchen layout interactively and rotate signature meals 360° with real-time steam
              particles — running natively on standard laptops and mobile browsers.
            </p>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-ink">Interactive Home Kitchen Layout</h2>
              <span className="text-xs font-medium text-ink-soft">Drag to orbit · Scroll to zoom</span>
            </div>
            <KitchenScene3D />
          </section>

          <section className="grid gap-8 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-2xl font-bold text-ink">360° Food Rotation &amp; Steam</h2>
                <div className="flex gap-1.5">
                  {([
                    ['thali', 'North Thali'],
                    ['biryani', 'Sunday Handi'],
                    ['south', 'South Meal'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setDish(key)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                        dish === key ? 'bg-ink text-white' : 'border border-line bg-surface text-ink-muted hover:bg-sand'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <FoodViewer3D
                accent={dish}
                title={
                  dish === 'biryani'
                    ? 'Sunday Dum Handi Biryani — 360°'
                    : dish === 'south'
                      ? 'South Indian Banana Leaf Meal — 360°'
                      : 'Ghar Jaisa North Indian Thali — 360°'
                }
                heightClass="h-[340px]"
              />
            </div>

            <div className="lg:col-span-5 rounded-3xl border border-line bg-surface p-6 shadow-warm space-y-4">
              <div className="flex items-center gap-2">
                <Cpu className="h-5 w-5 text-brand-600" />
                <h3 className="font-display text-lg font-bold text-ink">
                  Video-to-3D Pipeline Evaluation (<code className="rounded bg-sand px-1.5 py-0.5 font-mono text-sm">vid2scene</code>)
                </h3>
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                We evaluated <strong>samuelm2/vid2scene</strong> and Gaussian Splatting tools against BANGYA&apos;s hardware
                goals (Windows 11 + 8GB RAM laptops &amp; mobile phones). Photorealistic video-to-3D reconstruction requires
                a dedicated <strong>NVIDIA CUDA GPU</strong> and cannot run inside standard browsers or CPU-only hosting.
              </p>
              <div className="rounded-2xl border border-line bg-canvas p-4 text-xs space-y-2">
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Video className="h-4 w-4 text-sage-700" /> What Is Live Today
                </div>
                <ul className="space-y-1 text-ink-muted">
                  <li>• Lightweight Three.js interactive kitchen walkthrough &amp; 360° food viewer</li>
                  <li>• Partner Studio kitchen video upload queue (<code className="rounded bg-sand px-1 py-0.5 font-mono text-[11px] text-ink">KitchenMedia</code> DB table)</li>
                  <li>• Status tracked honestly as <code className="rounded bg-sand px-1 py-0.5 font-mono text-[11px] text-ink">AWAITING_GPU_PIPELINE</code> until a cloud GPU worker is approved</li>
                </ul>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Link
                  href="/partner"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                >
                  Partner Video Upload <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/ai"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-sand"
                >
                  <Sparkles className="h-3.5 w-3.5 text-brand-600" /> Try 3D AI Companion
                </Link>
              </div>
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
