import React from 'react';
import Link from 'next/link';
import { ArrowLeft, MapPinOff } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';

export default function NotFound() {
  return (
    <>
      <Navbar />
      <main className="flex flex-1 items-center justify-center px-4 py-20">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 text-center shadow-warm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-sand text-brand-700">
            <MapPinOff className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-700">Error 404</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-ink">Page not found</h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            The page you&rsquo;re looking for doesn&rsquo;t exist or may have moved.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-11 items-center rounded-xl border border-line bg-canvas px-5 text-sm font-semibold text-ink transition-colors hover:bg-sand"
            >
              Contact us
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
