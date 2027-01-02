'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChefHat, KeyRound, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';

interface ChefBookingItem {
  id: string;
  bookingCode: string;
  serviceDate: string;
  startTime: string;
  endTime: string;
  headcount: number;
  totalPaise: number;
  netPayablePaise: number;
  status: string;
  addressLine: string;
  customer: { id: string; fullName: string };
  chefProfile: { id: string; userId: string; specialty: string | null; user: { fullName: string } };
  dishPricingRule: { id: string; dishName: string } | null;
  payment: { gateway: string; status: string; reference: string } | null;
  pickupToken: { id: string; expiresAt: string; usedAt: string | null } | null;
}

/**
 * Shared live Model B Chef-at-Home Bookings panel mounted inside /dashboard and /partner.
 * Automatically scopes actions to customer vs assigned chef / admin role.
 */
export function ChefBookingsPanel({ mode }: { mode: 'customer' | 'partner' }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const bookingsQ = useQuery({
    queryKey: ['chef-bookings', user?.id],
    queryFn: () => apiRequest<ChefBookingItem[]>('/chef/bookings'),
    enabled: Boolean(user),
  });

  const handleStatus = async (id: string, status: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      await apiRequest(`/chef/bookings/${id}/status`, { method: 'PATCH', body: { status } });
      setNotice({ type: 'ok', text: `Chef booking updated to ${status}.` });
      await qc.invalidateQueries({ queryKey: ['chef-bookings'] });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Status update failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleVerifyOtp = async (id: string) => {
    const otp = (otpInputs[id] ?? '').trim();
    if (!/^\d{6}$/.test(otp)) {
      setNotice({ type: 'err', text: 'Enter the exact 6-digit handover OTP.' });
      return;
    }
    setBusyId(id);
    setNotice(null);
    try {
      await apiRequest(`/chef/bookings/${id}/verify-pickup`, { method: 'POST', body: { otp } });
      setOtpInputs((prev) => ({ ...prev, [id]: '' }));
      setNotice({ type: 'ok', text: 'OTP verified! Booking marked COMPLETED.' });
      await qc.invalidateQueries({ queryKey: ['chef-bookings'] });
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Invalid or expired OTP.' });
    } finally {
      setBusyId(null);
    }
  };

  const rows = bookingsQ.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">
            {mode === 'partner' ? 'Incoming Chef-at-Home Bookings' : 'My Chef-at-Home Bookings'}
          </h2>
          <p className="text-xs text-ink-muted">
            {mode === 'partner'
              ? 'Manage scheduled private cooking gigs, mark ready, and confirm completion via single-use OTP.'
              : 'Private home-chef bookings synced to your calendar with transparent per-head pricing.'}
          </p>
        </div>
        <Link
          href="/chefs"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-600"
        >
          <ChefHat className="h-3.5 w-3.5" />
          {mode === 'partner' ? 'Open Chef Marketplace' : 'Book a Home Chef'}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-medium ${
            notice.type === 'ok'
              ? 'border-sage-600/35 bg-sage-50 text-sage-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {notice.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {notice.text}
        </div>
      )}

      {bookingsQ.isLoading ? (
        <div className="h-28 animate-pulse rounded-2xl bg-sand" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface p-6 text-sm text-ink-muted">
          No Chef-at-Home bookings yet.{' '}
          <Link href="/chefs" className="font-semibold text-brand-700 hover:underline">
            Explore verified chefs →
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((b) => {
            const isAssignedChef =
              user &&
              (b.chefProfile.userId === user.id ||
                user.role === 'ADMIN' ||
                user.role === 'SUPER_ADMIN');
            const isCustomer = user && b.customer.id === user.id;

            return (
              <div key={b.id} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-ink">{b.bookingCode}</span>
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
                    <p className="mt-1.5 font-display text-base font-bold text-ink">
                      {b.dishPricingRule?.dishName ?? `Chef Booking with ${b.chefProfile.user.fullName}`}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted tabular-nums">
                      {b.serviceDate.slice(0, 10)} · {b.startTime}–{b.endTime} · {b.headcount} guests ·{' '}
                      {mode === 'partner'
                        ? `Net payout ${formatINR(b.netPayablePaise)}`
                        : `Total ${formatINR(b.totalPaise)}`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-soft">
                      {mode === 'partner'
                        ? `Customer: ${b.customer.fullName} · ${b.addressLine}`
                        : `Chef: ${b.chefProfile.user.fullName} · ${b.addressLine}`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isCustomer && !['COMPLETED', 'CANCELLED', 'REFUNDED'].includes(b.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={busyId === b.id}
                        onClick={() => void handleStatus(b.id, 'CANCELLED')}
                      >
                        Cancel
                      </Button>
                    )}
                    {isAssignedChef && b.status === 'CONFIRMED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        loading={busyId === b.id}
                        onClick={() => void handleStatus(b.id, 'READY_FOR_PICKUP')}
                      >
                        Mark Ready
                      </Button>
                    )}
                  </div>
                </div>

                {isAssignedChef &&
                  b.pickupToken &&
                  !b.pickupToken.usedAt &&
                  !['CANCELLED', 'COMPLETED'].includes(b.status) && (
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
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
                        placeholder="6-digit OTP"
                        className="h-9 w-36 rounded-xl border border-line bg-canvas px-3 font-mono text-sm tracking-widest text-ink"
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busyId === b.id}
                        leftIcon={<KeyRound className="h-3.5 w-3.5" />}
                        onClick={() => void handleVerifyOtp(b.id)}
                      >
                        Verify &amp; Complete
                      </Button>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
