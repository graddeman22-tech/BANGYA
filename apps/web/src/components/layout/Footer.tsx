'use client';

import React from 'react';
import Link from 'next/link';
import { Phone, MessageCircle, MapPin } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { usePublicConfig } from '@/hooks/usePublicConfig';

export function Footer() {
  const { data: config } = usePublicConfig();

  return (
    <footer className="border-t border-line bg-ink text-stone-300 pb-20 md:pb-0">
      <div className="bangya-container py-14">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <BrandMark size={34} />
              <div>
                <p className="font-display text-lg font-bold text-brand-400">
                  {config?.companyName ?? 'BANGYA'}
                </p>
                <p className="text-xs text-stone-400">
                  {config?.tagline ?? 'Ghar Jaisa Khana, Har Roz'}
                </p>
              </div>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-stone-400">
              A neighborhood self-pickup marketplace connecting students, bachelors, and working
              professionals with verified home kitchens within a strict 1 KM radius. Zero delivery
              fleet. Zero delivery fees.
            </p>
            {config && (
              <div className="mt-5 space-y-2 text-xs text-stone-300">
                <p className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-400" aria-hidden="true" />
                  <span>{config.office.formatted}</span>
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <a
                    href={config.contact.telUrl}
                    className="inline-flex items-center gap-1.5 text-stone-200 hover:text-white transition-colors tabular-nums"
                  >
                    <Phone className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
                    {config.contact.phoneDisplay}
                  </a>
                  <a
                    href={config.whatsapp.clickToChatUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 transition-colors"
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    WhatsApp Support
                  </a>
                </div>
              </div>
            )}
          </div>

          <div>
            <h4 className="font-sans text-xs font-semibold uppercase tracking-wider text-stone-400">
              Company
            </h4>
            <ul className="mt-3.5 space-y-2.5 text-sm">
              <li>
                <Link href="/our-story" className="hover:text-white transition-colors">
                  Our Story
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link href="/#nearby" className="hover:text-white transition-colors">
                  Discover Kitchens
                </Link>
              </li>
              <li>
                <Link href="/chefs" className="hover:text-white transition-colors">
                  Book a Home Chef
                </Link>
              </li>
              <li>
                <Link href="/explore-3d" className="hover:text-white transition-colors">
                  3D Kitchen Tour
                </Link>
              </li>
              <li>
                <Link href="/ai" className="hover:text-white transition-colors">
                  BANGYA AI Companion
                </Link>
              </li>
              <li>
                <Link href="/register?role=PARTNER" className="hover:text-white transition-colors">
                  Become a Kitchen Partner
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-sans text-xs font-semibold uppercase tracking-wider text-stone-400">
              Trust &amp; Access
            </h4>
            <ul className="mt-3.5 space-y-2.5 text-sm text-stone-400">
              <li>FSSAI &amp; KYC Verification</li>
              <li>OTP / QR Verified Pickup</li>
              <li>Weekly Partner Settlements</li>
              <li>
                <Link href="/login" className="text-stone-300 hover:text-white transition-colors">
                  Partner &amp; Admin Login
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-stone-800 pt-6 text-xs text-stone-500 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {config?.companyName ?? 'BANGYA'}. Founded by{' '}
            {config?.founder.name ?? 'Brijesh Bhardwaj'} ({config?.founder.designation ?? 'Founder & CEO'}).
          </p>
          <p>{config?.office.formatted ?? 'New Ashok Nagar, New Delhi – 110096, India'}</p>
        </div>
      </div>
    </footer>
  );
}
