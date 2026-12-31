'use client';

import React from 'react';
import {
  MapPin,
  ShieldCheck,
  QrCode,
  Sparkles,
  ChefHat,
  Box,
  Wallet,
  Mic,
} from 'lucide-react';

const ITEMS = [
  { icon: MapPin, text: '1 KM Strict Walking Radius' },
  { icon: Wallet, text: '₹0 Delivery Fee Forever' },
  { icon: ShieldCheck, text: 'FSSAI & KYC Verified Kitchens' },
  { icon: QrCode, text: 'Single-Use OTP / QR Pickup' },
  { icon: Sparkles, text: 'Limited Sunday Specials' },
  { icon: Box, text: 'Interactive 3D Kitchen Tours' },
  { icon: Mic, text: 'Hindi & English Voice AI' },
  { icon: ChefHat, text: 'Weekly Home-Chef Payouts' },
];

export function MarqueeStrip() {
  const row = (prefix: string) => (
    <div className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={prefix === 'dup'}>
      {ITEMS.map(({ icon: Icon, text }) => (
        <span
          key={`${prefix}-${text}`}
          className="inline-flex items-center gap-2.5 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100/80 text-brand-700">
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          {text}
          <span className="ml-4 h-1 w-1 rounded-full bg-brand-300" />
        </span>
      ))}
    </div>
  );

  return (
    <section
      aria-label="BANGYA marketplace highlights"
      className="relative overflow-hidden border-y border-line/80 bg-sand/55 py-4"
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-canvas to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-canvas to-transparent" />
      <div className="bangya-marquee flex w-max">
        {row('main')}
        {row('dup')}
      </div>
    </section>
  );
}
