'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChefHat,
  KeyRound,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Plus,
  Trash2,
  Settings2,
} from 'lucide-react';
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

interface ChefProfileData {
  id: string;
  specialty: string | null;
  yearsExperience: number | null;
  serviceRadiusKm: number;
  isAvailableForBooking: boolean;
  bio: string | null;
  hourlyRatePaise: number | null;
}

interface PricingRuleItem {
  id: string;
  dishName: string;
  basePricePaise: number;
  perHeadPricePaise: number | null;
  minHeadcount: number;
  maxHeadcount: number;
  durationHours: number | null;
  isActive: boolean;
}

/**
 * Shared live Model B Chef-at-Home management & bookings panel.
 * - customer: view/cancel personal bookings + link to /chefs
 * - partner: edit chef profile, manage dish pricing rules, advance status & verify OTP
 * - admin: oversee all platform chef bookings
 */
export function ChefBookingsPanel({
  mode,
  kitchenId,
}: {
  mode: 'customer' | 'partner' | 'admin';
  kitchenId?: string;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Partner Chef Profile form state
  const [specialty, setSpecialty] = useState('');
  const [bio, setBio] = useState('');
  const [hourlyRupees, setHourlyRupees] = useState('350');
  const [isAvailable, setIsAvailable] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  // Partner New Pricing Rule form state
  const [ruleDishName, setRuleDishName] = useState('');
  const [ruleBaseRupees, setRuleBaseRupees] = useState('600');
  const [rulePerHeadRupees, setRulePerHeadRupees] = useState('140');
  const [ruleMinHc, setRuleMinHc] = useState('2');
  const [ruleMaxHc, setRuleMaxHc] = useState('12');
  const [savingRule, setSavingRule] = useState(false);

  const bookingsQ = useQuery({
    queryKey: ['chef-bookings', user?.id, mode],
    queryFn: () => apiRequest<ChefBookingItem[]>('/chef/bookings'),
    enabled: Boolean(user),
  });

  const profileQ = useQuery({
    queryKey: ['chef-profile', user?.id],
    queryFn: () => apiRequest<ChefProfileData | null>('/chef/profile'),
    enabled: Boolean(user && mode === 'partner'),
  });

  const rulesQ = useQuery({
    queryKey: ['chef-pricing-rules', kitchenId],
    queryFn: () => apiRequest<PricingRuleItem[]>(`/chef/pricing-rules/${kitchenId}`),
    enabled: Boolean(mode === 'partner' && kitchenId),
  });

  useEffect(() => {
    if (profileQ.data) {
      setSpecialty(profileQ.data.specialty ?? '');
      setBio(profileQ.data.bio ?? '');
      setHourlyRupees(String(Math.round((profileQ.data.hourlyRatePaise ?? 0) / 100)));
      setIsAvailable(profileQ.data.isAvailableForBooking);
    }
  }, [profileQ.data]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setNotice(null);
    try {
      const payload = {
        specialty: specialty.trim() || undefined,
        bio: bio.trim() || undefined,
        hourlyRatePaise: Math.max(0, Math.round(Number(hourlyRupees || 0) * 100)),
        isAvailableForBooking: isAvailable,
      };
      await apiRequest('/chef/profile', {
        method: profileQ.data ? 'PATCH' : 'POST',
        body: payload,
      });
      setNotice({ type: 'ok', text: 'Chef-at-Home profile saved and live on /chefs.' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['chef-profile'] }),
        qc.invalidateQueries({ queryKey: ['chef-directory'] }),
      ]);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not save profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitchenId) {
      setNotice({ type: 'err', text: 'No linked kitchen found to attach pricing package.' });
      return;
    }
    setSavingRule(true);
    setNotice(null);
    try {
      await apiRequest('/chef/pricing-rules', {
        method: 'POST',
        body: {
          kitchenId,
          dishName: ruleDishName.trim(),
          basePricePaise: Math.round(Number(ruleBaseRupees) * 100),
          perHeadPricePaise: rulePerHeadRupees ? Math.round(Number(rulePerHeadRupees) * 100) : null,
          minHeadcount: Number(ruleMinHc),
          maxHeadcount: Number(ruleMaxHc),
          durationHours: 3,
          isActive: true,
        },
      });
      setRuleDishName('');
      setNotice({ type: 'ok', text: 'Dish package added and visible on /chefs.' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['chef-pricing-rules', kitchenId] }),
        qc.invalidateQueries({ queryKey: ['chef-directory'] }),
      ]);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not add package.' });
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeactivateRule = async (id: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      await apiRequest(`/chef/pricing-rules/${id}`, { method: 'DELETE' });
      setNotice({ type: 'ok', text: 'Dish package deactivated.' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['chef-pricing-rules', kitchenId] }),
        qc.invalidateQueries({ queryKey: ['chef-directory'] }),
      ]);
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Could not remove package.' });
    } finally {
      setBusyId(null);
    }
  };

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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">
            {mode === 'admin'
              ? 'All Platform Chef-at-Home Bookings'
              : mode === 'partner'
                ? 'Chef-at-Home Studio & Bookings'
                : 'My Chef-at-Home Bookings'}
          </h2>
          <p className="text-xs text-ink-muted">
            {mode === 'admin'
              ? 'Audit and manage Model B private home-chef bookings across all kitchens.'
              : mode === 'partner'
                ? 'Manage your public chef profile, dish packages, and incoming private bookings.'
                : 'Private home-chef bookings synced to your calendar with transparent per-head pricing.'}
          </p>
        </div>
        <Link
          href="/chefs"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-ink px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-600"
        >
          <ChefHat className="h-3.5 w-3.5" />
          {mode === 'customer' ? 'Book a Home Chef' : 'Open Chef Marketplace'}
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

      {/* Partner Self-Service Chef Profile & Dish Pricing Rules */}
      {mode === 'partner' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleSaveProfile}
            className="rounded-2xl border border-line bg-surface p-5 shadow-warm space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-brand-600" /> Public Chef Profile
              </h3>
              <Badge variant={isAvailable ? 'sage' : 'neutral'}>
                {isAvailable ? 'Open for Bookings' : 'Paused'}
              </Badge>
            </div>
            <input
              value={specialty}
              onChange={(e) => setSpecialty(e.target.value)}
              placeholder="Specialty (e.g., North Indian Festive Thalis)"
              className="h-9 w-full rounded-xl border border-line bg-canvas px-3 text-xs text-ink"
            />
            <div className="grid grid-cols-2 gap-2.5 items-center">
              <div>
                <label className="text-[11px] font-semibold text-ink-soft">Base Rate (₹/hr)</label>
                <input
                  type="number"
                  min={0}
                  value={hourlyRupees}
                  onChange={(e) => setHourlyRupees(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-line bg-canvas px-3 text-xs text-ink tabular-nums"
                />
              </div>
              <label className="mt-4 flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-canvas px-3 h-9 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="accent-brand-600"
                />
                Available
              </label>
            </div>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Short bio describing your home cooking experience…"
              className="w-full rounded-xl border border-line bg-canvas p-2.5 text-xs text-ink"
            />
            <Button type="submit" size="sm" loading={savingProfile}>
              {profileQ.data ? 'Save Chef Profile' : 'Activate Chef Profile'}
            </Button>
          </form>

          <div className="rounded-2xl border border-line bg-surface p-5 shadow-warm space-y-3">
            <h3 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <Plus className="h-4 w-4 text-brand-600" /> Dish Pricing Packages
            </h3>
            {kitchenId ? (
              <>
                <form onSubmit={handleCreateRule} className="space-y-2.5">
                  <input
                    required
                    value={ruleDishName}
                    onChange={(e) => setRuleDishName(e.target.value)}
                    placeholder="Package name (e.g., Weekend Dal Makhani Feast)"
                    className="h-9 w-full rounded-xl border border-line bg-canvas px-3 text-xs text-ink"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    <input
                      type="number"
                      required
                      min={0}
                      value={ruleBaseRupees}
                      onChange={(e) => setRuleBaseRupees(e.target.value)}
                      placeholder="Base ₹"
                      title="Base price in ₹"
                      className="h-9 rounded-xl border border-line bg-canvas px-2 text-xs text-ink tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={rulePerHeadRupees}
                      onChange={(e) => setRulePerHeadRupees(e.target.value)}
                      placeholder="Per-head ₹"
                      title="Per-head price in ₹"
                      className="h-9 rounded-xl border border-line bg-canvas px-2 text-xs text-ink tabular-nums"
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      max={50}
                      value={ruleMinHc}
                      onChange={(e) => setRuleMinHc(e.target.value)}
                      placeholder="Min"
                      title="Min headcount"
                      className="h-9 rounded-xl border border-line bg-canvas px-2 text-xs text-ink tabular-nums"
                    />
                    <input
                      type="number"
                      required
                      min={1}
                      max={50}
                      value={ruleMaxHc}
                      onChange={(e) => setRuleMaxHc(e.target.value)}
                      placeholder="Max"
                      title="Max headcount"
                      className="h-9 rounded-xl border border-line bg-canvas px-2 text-xs text-ink tabular-nums"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="secondary" loading={savingRule}>
                    Add Package
                  </Button>
                </form>

                <div className="max-h-40 space-y-1.5 overflow-y-auto border-t border-line pt-2.5">
                  {(rulesQ.data ?? []).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">{r.dishName}</p>
                        <p className="text-[11px] text-ink-soft tabular-nums">
                          Base {formatINR(r.basePricePaise)}
                          {r.perHeadPricePaise !== null ? ` + ${formatINR(r.perHeadPricePaise)}/head` : ''} ·{' '}
                          {r.minHeadcount}–{r.maxHeadcount} guests
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeactivateRule(r.id)}
                        disabled={busyId === r.id}
                        aria-label={`Remove ${r.dishName}`}
                        className="rounded-lg p-1.5 text-ink-soft hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {!rulesQ.isLoading && !(rulesQ.data?.length) && (
                    <p className="text-[11px] text-ink-soft">No active packages yet.</p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-ink-muted">
                Link an approved kitchen profile first to publish Chef-at-Home dish packages.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Bookings List */}
      <div className="space-y-3">
        <h3 className="font-display text-lg font-bold text-ink">
          {mode === 'partner' ? 'Incoming Bookings' : mode === 'admin' ? 'Booking Ledger' : 'Active & Past Bookings'}
        </h3>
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
            {rows.map((b, idx) => {
              const isAssignedChef =
                user &&
                (b.chefProfile.userId === user.id ||
                  user.role === 'ADMIN' ||
                  user.role === 'SUPER_ADMIN');
              const isCustomer = user && b.customer.id === user.id;

              return (
                <motion.div
                  key={b.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: Math.min(idx * 0.04, 0.2) }}
                  className="rounded-2xl border border-line bg-surface p-5 shadow-warm"
                >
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
                        {mode === 'customer'
                          ? `Chef: ${b.chefProfile.user.fullName} · ${b.addressLine}`
                          : `Customer: ${b.customer.fullName} · Chef: ${b.chefProfile.user.fullName} · ${b.addressLine}`}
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
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
