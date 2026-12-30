import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Star, MapPin, Clock, ArrowUpRight, Sparkles } from 'lucide-react';
import { formatDistanceMeters, formatINR } from '@bangya/shared';
import type { DiscoveredKitchen } from '@/lib/api';
import { Badge, DietDot } from '@/components/ui/Badge';

export function KitchenCard({ kitchen }: { kitchen: DiscoveredKitchen }) {
  const primarySlot = kitchen.slots[0];
  const hasSunday = kitchen.sundaySpecials.length > 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-warm transition-all duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-warm-lg">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-sand">
        <img
          src={kitchen.coverImageUrl ?? '/images/hero-thali.jpg'}
          alt={`${kitchen.name} home-style meal`}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
          <Badge variant="ink" className="bg-ink/85 backdrop-blur-sm">
            <MapPin className="h-3 w-3 text-brand-300" aria-hidden="true" />
            <span className="tabular-nums">{formatDistanceMeters(kitchen.distanceMeters)} away</span>
          </Badge>
          {kitchen.fssaiVerified && (
            <Badge variant="sage" className="bg-white/95 shadow-sm backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-sage-700" aria-hidden="true" />
              Verified
            </Badge>
          )}
        </div>
        {hasSunday && (
          <div className="absolute bottom-3 left-3">
            <Badge variant="turmeric" className="bg-turmeric-50/95 shadow-sm backdrop-blur-sm">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Sunday Special
            </Badge>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              {kitchen.dietTypes.includes('VEG') && <DietDot dietType="VEG" />}
              <h3 className="font-display text-lg font-semibold leading-snug text-ink">
                {kitchen.name}
              </h3>
            </div>
            <p className="mt-0.5 text-xs font-medium text-ink-soft">{kitchen.locality}</p>
          </div>

          <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-turmeric-50 px-2 py-1 text-xs font-bold text-turmeric-700 tabular-nums">
            <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            {kitchen.avgRating.toFixed(1)}
            <span className="font-normal text-ink-soft">({kitchen.reviewCount})</span>
          </div>
        </div>

        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-ink-muted">
          {kitchen.tagline ?? kitchen.description}
        </p>

        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {kitchen.cuisineTags.slice(0, 3).map((tag) => (
            <Badge key={tag} variant="neutral">
              {tag}
            </Badge>
          ))}
        </div>

        {primarySlot && (
          <div className="mt-4 flex items-center justify-between rounded-xl bg-canvas px-3 py-2 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-brand-600" aria-hidden="true" />
              Pickup {primarySlot.pickupWindowStart}–{primarySlot.pickupWindowEnd}
            </span>
            <span className="font-semibold text-sage-700 tabular-nums">
              {kitchen.remainingSeatsToday > 0
                ? `${kitchen.remainingSeatsToday} seats left`
                : 'Waitlist'}
            </span>
          </div>
        )}

        <div className="mt-auto flex items-end justify-between border-t border-line pt-4 mt-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider text-ink-soft">
              15-Day Plan From
            </p>
            <p className="font-display text-xl font-bold text-ink tabular-nums">
              {kitchen.startingFifteenDayPaise !== null
                ? formatINR(kitchen.startingFifteenDayPaise)
                : '—'}
            </p>
            <p className="text-[11px] text-sage-700 font-medium">₹0 delivery · Self-pickup</p>
          </div>
          <Link
            href={`/kitchens/${kitchen.slug}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-ink px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-600"
          >
            View Menu
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
