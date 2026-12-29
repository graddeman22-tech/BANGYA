'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, MessageSquare, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/Badge';

export default function AdminWorkspacePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="h-48 animate-pulse rounded-3xl bg-sand" />
        </main>
      </>
    );
  }

  if (user.role !== 'ADMIN') {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="max-w-lg rounded-3xl border border-red-200 bg-red-50 p-8">
            <h1 className="font-display text-2xl font-bold text-red-900">Access restricted</h1>
            <p className="mt-2 text-sm text-red-800">Admin role required.</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="bangya-container flex-1 py-12 space-y-8">
        <div className="rounded-3xl border border-line bg-surface p-8 shadow-warm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sage">
              <ShieldCheck className="h-3.5 w-3.5" />
              RBAC Verified: {user.role}
            </Badge>
            <Badge variant="brand">WhatsApp AI Automation Live</Badge>
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-ink">BANGYA Admin Console</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">
            Manage platform operations, WhatsApp AI customer support, Hindi/English FAQs, message templates, and human handover queues.
          </p>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <Link
              href="/admin/whatsapp"
              className="group flex flex-col rounded-2xl border-2 border-brand-600 bg-brand-50/40 p-6 transition-all hover:bg-brand-50"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
                <MessageSquare className="h-5 w-5" />
              </div>
              <h2 className="mt-4 font-display text-xl font-bold text-ink">
                WhatsApp Automation Control Panel
              </h2>
              <p className="mt-1.5 text-sm text-ink-muted">
                Configure AI bot toggles, Hindi/English messages, live inbox, human handover, FAQs, templates, delivery logs, and test simulator.
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                Open Control Panel <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>

            <div className="rounded-2xl border border-line bg-canvas p-6">
              <h2 className="font-display text-xl font-bold text-ink">Upcoming Admin Modules</h2>
              <ul className="mt-3 space-y-2 text-sm text-ink-muted">
                <li>• Partner KYC &amp; FSSAI verification queue</li>
                <li>• Kitchen approval &amp; suspension controls</li>
                <li>• Payment webhooks &amp; refund reconciliation</li>
                <li>• Weekly partner settlement batches &amp; payouts</li>
                <li>• Commission config &amp; audit logs</li>
              </ul>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
