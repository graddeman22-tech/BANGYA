import React from 'react';
import { BrandMark } from '@/components/ui/BrandMark';

/**
 * Branded route-level loading state shown while Next.js streams dynamic segments.
 */
export default function Loading() {
  return (
    <div
      className="flex min-h-[60vh] flex-1 flex-col items-center justify-center bg-canvas px-4 py-16"
      role="status"
      aria-live="polite"
      aria-label="Loading BANGYA"
    >
      <div className="flex flex-col items-center gap-4">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <span className="absolute inset-0 rounded-full border-2 border-brand-200/70 border-t-brand-600 animate-spin" />
          <BrandMark size={34} />
        </div>
        <div className="text-center">
          <p className="font-display text-lg font-bold tracking-tight text-brand-700">BANGYA</p>
          <p className="mt-0.5 text-xs font-medium text-ink-soft">
            Preparing fresh home-style kitchens…
          </p>
        </div>
      </div>
    </div>
  );
}
