'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  MessageSquare,
  ArrowRight,
  Users,
  ChefHat,
  Wallet,
  LifeBuoy,
  Package,
} from 'lucide-react';
import { formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/States';
import { ChefBookingsPanel } from '@/components/chef/ChefBookingsPanel';

interface AdminOverview {
  stats: {
    totalCustomers: number;
    totalPartners: number;
    totalKitchens: number;
    pendingKitchens: number;
    activeSubscriptions: number;
    totalOrders: number;
    capturedRevenuePaise: number;
    openTickets: number;
    defaultCommissionBps: number;
    discoveryRadiusMeters: number;
  };
  customers: Array<{
    id: string;
    fullName: string;
    email: string;
    phone: string;
    status: string;
    whatsappOptIn: boolean;
    callOptIn: boolean;
    _count: { mealOrders: number; subscriptions: number };
  }>;
  partners: Array<{
    id: string;
    kycStatus: string;
    fssaiNumber: string | null;
    user: { id: string; fullName: string; email: string; phone: string; status: string };
    kitchens: Array<{
      id: string;
      name: string;
      locality: string;
      city: string;
      status: string;
      commissionBps: number | null;
      avgRating: number;
    }>;
  }>;
  orders: Array<{
    id: string;
    orderCode: string;
    itemTitle: string;
    serviceDate: string;
    prepStatus: string;
    pickupStatus: string;
    pricePaise: number;
    customer: { fullName: string };
    kitchen: { name: string };
  }>;
  subscriptions: Array<{
    id: string;
    code: string;
    planType: string;
    status: string;
    totalPaise: number;
    customer: { fullName: string };
    kitchen: { name: string };
  }>;
  payments: Array<{
    id: string;
    reference: string;
    gateway: string;
    status: string;
    amountPaise: number;
    customer: { fullName: string };
    createdAt: string;
  }>;
  refunds: Array<{
    id: string;
    refundRef: string;
    amountPaise: number;
    reason: string;
    status: string;
    payment: { reference: string };
  }>;
  settlements: Array<{
    id: string;
    settlementRef: string;
    weekStart: string;
    weekEnd: string;
    grossSalesPaise: number;
    commissionPaise: number;
    netPayablePaise: number;
    status: string;
    payoutRef: string | null;
    partnerProfile: { user: { fullName: string }; bankAccountMasked: string | null };
  }>;
  tickets: Array<{
    id: string;
    ticketCode: string;
    subject: string;
    category: string;
    status: string;
    resolution: string | null;
    user: { fullName: string; email: string };
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
    actor: { fullName: string } | null;
  }>;
}

type AdminTab = 'overview' | 'customers' | 'partners' | 'orders' | 'chefs' | 'finance' | 'tickets' | 'audit';

export default function AdminWorkspacePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) router.replace('/login');
  }, [authLoading, user, router]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiRequest<AdminOverview>('/admin/overview'),
    enabled: Boolean(user && (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN')),
  });

  const flash = (msg: string) => {
    setErrorMsg(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 5000);
  };

  if (authLoading || isLoading) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12"><div className="h-64 animate-pulse rounded-3xl bg-sand" /></main>
        <Footer />
      </>
    );
  }

  if (isError) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12">
          <ErrorState
            title="Could not load Admin Console"
            message={error instanceof Error ? error.message : 'Unable to reach BANGYA API.'}
            onRetry={() => void refetch()}
          />
        </main>
        <Footer />
      </>
    );
  }

  if (!user || (user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN')) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="max-w-lg rounded-3xl border border-red-200 bg-red-50 p-8">
            <h1 className="font-display text-2xl font-bold text-red-900">Access restricted</h1>
            <p className="mt-2 text-sm text-red-800">Super Admin role required.</p>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const updateKitchenStatus = async (id: string, status: string) => {
    try {
      await apiRequest(`/admin/kitchens/${id}/status`, { method: 'PATCH', body: { status } });
      flash(`Kitchen updated to ${status}.`);
      await qc.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to update kitchen.');
    }
  };

  const updateUserStatus = async (id: string, status: string) => {
    try {
      await apiRequest(`/admin/users/${id}/status`, { method: 'PATCH', body: { status } });
      flash(`User account updated to ${status}.`);
      await qc.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to update user.');
    }
  };

  const generateSettlements = async () => {
    try {
      const res = await apiRequest<{ generatedCount: number }>('/admin/settlements/generate', { method: 'POST' });
      flash(`Generated/updated ${res.generatedCount} weekly partner settlement batch(es).`);
      await qc.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Settlement generation failed.');
    }
  };

  const markSettlementPaid = async (id: string) => {
    try {
      await apiRequest(`/admin/settlements/${id}/pay`, { method: 'PATCH', body: {} });
      flash('Settlement marked PAID with audit record.');
      await qc.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to mark settlement paid.');
    }
  };

  const resolveTicket = async (id: string) => {
    try {
      await apiRequest(`/admin/tickets/${id}`, {
        method: 'PATCH',
        body: { status: 'RESOLVED', resolution: 'Reviewed and resolved by BANGYA Super Admin.' },
      });
      flash('Ticket marked RESOLVED.');
      await qc.invalidateQueries({ queryKey: ['admin-overview'] });
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Failed to resolve ticket.');
    }
  };

  return (
    <>
      <Navbar />
      <main className="bangya-container flex-1 py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-3xl border border-line bg-surface p-6 shadow-warm">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="sage"><ShieldCheck className="h-3.5 w-3.5" /> Super Admin Console</Badge>
              <Badge variant="brand">Radius: {data?.stats.discoveryRadiusMeters ?? 1000}m</Badge>
              <Badge variant="neutral">Default Commission: {((data?.stats.defaultCommissionBps ?? 1200) / 100).toFixed(1)}%</Badge>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold text-ink">BANGYA Operations Control</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Full platform governance: customers, partner KYC approvals, orders, payments, refunds, weekly settlements, tickets &amp; WhatsApp AI.
            </p>
          </div>
          <Link
            href="/admin/whatsapp"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <MessageSquare className="h-4 w-4" /> WhatsApp Automation <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {notice && <div className="rounded-2xl border border-sage-600/30 bg-sage-50 px-4 py-3 text-sm font-medium text-sage-800">{notice}</div>}
        {errorMsg && <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">{errorMsg}</div>}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            { label: 'Customers', value: data?.stats.totalCustomers ?? 0, icon: Users },
            { label: 'Kitchens', value: data?.stats.totalKitchens ?? 0, icon: ChefHat },
            { label: 'Active Plans', value: data?.stats.activeSubscriptions ?? 0, icon: Package },
            { label: 'Captured Revenue', value: formatINR(data?.stats.capturedRevenuePaise ?? 0), icon: Wallet },
            { label: 'Open Tickets', value: data?.stats.openTickets ?? 0, icon: LifeBuoy },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
              <k.icon className="h-4 w-4 text-brand-600" />
              <p className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">{k.value}</p>
              <p className="text-xs text-ink-muted">{k.label}</p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-line pb-3">
          {([
            ['overview', 'Overview'],
            ['customers', 'Customers'],
            ['partners', 'Partners & Kitchens'],
            ['orders', 'Orders & Plans'],
            ['chefs', 'Chef Bookings'],
            ['finance', 'Payments & Payouts'],
            ['tickets', 'Complaints & Support'],
            ['audit', 'Audit Logs'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
                tab === key ? 'bg-ink text-white' : 'bg-surface text-ink-muted hover:bg-sand hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <div className="grid gap-5 md:grid-cols-2">
            <Link href="/admin/whatsapp" className="group rounded-2xl border-2 border-brand-600 bg-brand-50/40 p-6 transition hover:bg-brand-50">
              <MessageSquare className="h-6 w-6 text-brand-600" />
              <h2 className="mt-3 font-display text-xl font-bold text-ink">WhatsApp AI Automation Console</h2>
              <p className="mt-1 text-sm text-ink-muted">Live inbox, Hindi/English FAQs, message templates, delivery logs &amp; bot toggles.</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
                Open Console <ArrowRight className="h-4 w-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
            <div className="rounded-2xl border border-line bg-surface p-6 shadow-warm space-y-3">
              <h2 className="font-display text-xl font-bold text-ink">Quick Governance Actions</h2>
              <p className="text-sm text-ink-muted">
                Pending kitchen approvals: <strong>{data?.stats.pendingKitchens ?? 0}</strong> · Open support tickets: <strong>{data?.stats.openTickets ?? 0}</strong>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => void generateSettlements()}>Generate Weekly Payout Batch</Button>
                <Button size="sm" variant="outline" onClick={() => setTab('partners')}>Review Kitchens</Button>
              </div>
            </div>
          </div>
        )}

        {tab === 'customers' && (
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-warm">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvas text-ink-soft">
                <tr>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Contact</th>
                  <th className="p-3">Orders / Plans</th>
                  <th className="p-3">Consent</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.customers.map((c) => (
                  <tr key={c.id}>
                    <td className="p-3 font-semibold text-ink">{c.fullName}</td>
                    <td className="p-3 text-ink-muted">{c.email}<br />{c.phone}</td>
                    <td className="p-3">{c._count.mealOrders} orders · {c._count.subscriptions} subs</td>
                    <td className="p-3">WA: {c.whatsappOptIn ? 'Yes' : 'No'} · Call: {c.callOptIn ? 'Yes' : 'No'}</td>
                    <td className="p-3"><Badge variant={c.status === 'ACTIVE' ? 'sage' : 'turmeric'}>{c.status}</Badge></td>
                    <td className="p-3">
                      <Button size="sm" variant="outline" onClick={() => void updateUserStatus(c.id, c.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')}>
                        {c.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'partners' && (
          <div className="space-y-4">
            {data?.partners.map((p) => (
              <div key={p.id} className="rounded-2xl border border-line bg-surface p-5 shadow-warm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold text-ink">{p.user.fullName}</h3>
                    <p className="text-xs text-ink-muted">{p.user.email} · {p.user.phone} · FSSAI: {p.fssaiNumber ?? 'Pending'}</p>
                  </div>
                  <Badge variant={p.kycStatus === 'APPROVED' ? 'sage' : 'turmeric'}>KYC: {p.kycStatus}</Badge>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {p.kitchens.map((k) => (
                    <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas p-3 text-xs">
                      <div>
                        <p className="font-bold text-ink">{k.name}</p>
                        <p className="text-ink-muted">{k.locality}, {k.city} · ★ {k.avgRating.toFixed(1)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={k.status === 'APPROVED' ? 'sage' : 'turmeric'}>{k.status}</Badge>
                        {k.status !== 'APPROVED' ? (
                          <Button size="sm" onClick={() => void updateKitchenStatus(k.id, 'APPROVED')}>Approve</Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => void updateKitchenStatus(k.id, 'SUSPENDED')}>Suspend</Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'orders' && (
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-warm">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvas text-ink-soft">
                <tr>
                  <th className="p-3">Order</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Kitchen</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Prep / Pickup</th>
                  <th className="p-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data?.orders.map((o) => (
                  <tr key={o.id}>
                    <td className="p-3 font-mono">{o.orderCode}</td>
                    <td className="p-3 font-semibold">{o.customer.fullName}</td>
                    <td className="p-3">{o.kitchen.name}</td>
                    <td className="p-3">{o.serviceDate.slice(0, 10)}</td>
                    <td className="p-3"><Badge variant="neutral">{o.prepStatus}</Badge> <Badge variant="turmeric">{o.pickupStatus}</Badge></td>
                    <td className="p-3 text-right font-bold tabular-nums">{formatINR(o.pricePaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'finance' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-warm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-ink">Weekly Partner Settlements</h2>
                <Button size="sm" onClick={() => void generateSettlements()}>Generate Batch</Button>
              </div>
              {data?.settlements.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3 text-xs">
                  <div>
                    <p className="font-bold text-ink">{s.partnerProfile.user.fullName} · {s.settlementRef}</p>
                    <p className="text-ink-muted">Gross {formatINR(s.grossSalesPaise)} · Fee {formatINR(s.commissionPaise)} · Net {formatINR(s.netPayablePaise)}</p>
                  </div>
                  {s.status === 'PAID' ? (
                    <Badge variant="sage">PAID</Badge>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => void markSettlementPaid(s.id)}>Mark Paid</Button>
                  )}
                </div>
              ))}
              {!data?.settlements.length && <p className="text-xs text-ink-muted">No settlements yet. Complete an OTP pickup and click Generate Batch.</p>}
            </div>

            <div className="rounded-2xl border border-line bg-surface p-5 shadow-warm space-y-3">
              <h2 className="font-display text-lg font-bold text-ink">Recent Payments</h2>
              {data?.payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-line bg-canvas p-3 text-xs">
                  <div>
                    <p className="font-bold text-ink">{p.customer.fullName} · {p.reference}</p>
                    <p className="text-ink-muted">{p.gateway}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold tabular-nums">{formatINR(p.amountPaise)}</p>
                    <Badge variant={p.status === 'CAPTURED' ? 'sage' : 'turmeric'}>{p.status}</Badge>
                  </div>
                </div>
              ))}
              {!data?.payments.length && <p className="text-xs text-ink-muted">No payments captured yet.</p>}
            </div>
          </div>
        )}

        {tab === 'tickets' && (
          <div className="space-y-3">
            {data?.tickets.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4 shadow-warm text-xs">
                <div>
                  <p className="font-bold text-ink text-sm">{t.subject}</p>
                  <p className="text-ink-muted">{t.ticketCode} · {t.user.fullName} ({t.user.email}) · {t.category}</p>
                  {t.resolution && <p className="mt-1 text-sage-800">{t.resolution}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={t.status === 'RESOLVED' ? 'sage' : 'turmeric'}>{t.status}</Badge>
                  {t.status !== 'RESOLVED' && (
                    <Button size="sm" onClick={() => void resolveTicket(t.id)}>Resolve</Button>
                  )}
                </div>
              </div>
            ))}
            {!data?.tickets.length && <p className="text-sm text-ink-muted">No support tickets filed yet.</p>}
          </div>
        )}

        {tab === 'audit' && (
          <div className="rounded-2xl border border-line bg-surface p-5 shadow-warm space-y-2 text-xs">
            {data?.auditLogs.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3 py-2">
                <div>
                  <span className="font-mono font-bold text-ink">{l.action}</span>{' '}
                  <span className="text-ink-muted">on {l.entityType} ({l.entityId.slice(0, 8)})</span>
                </div>
                <span className="text-ink-soft">{l.actor?.fullName ?? 'System'} · {new Date(l.createdAt).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'chefs' && <ChefBookingsPanel mode="admin" />}
      </main>
      <Footer />
    </>
  );
}
