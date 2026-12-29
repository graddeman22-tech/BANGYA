'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/Badge';

export function RoleWorkspaceShell({
  allowedRoles,
  title,
  subtitle,
  nextPhaseLabel,
  upcomingModules,
}: {
  allowedRoles: Array<'CUSTOMER' | 'PARTNER' | 'ADMIN'>;
  title: string;
  subtitle: string;
  nextPhaseLabel: string;
  upcomingModules: string[];
}) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="h-48 animate-pulse rounded-3xl bg-sand" />
        </main>
      </>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="max-w-lg rounded-3xl border border-red-200 bg-red-50 p-8">
            <h1 className="font-display text-2xl font-bold text-red-900">Access restricted</h1>
            <p className="mt-2 text-sm text-red-800">
              Your account role ({user?.role ?? 'Guest'}) does not have permission to open this workspace.
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
            >
              Return to homepage <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="bangya-container flex-1 py-12">
        <div className="rounded-3xl border border-line bg-surface p-8 shadow-warm">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="sage">
              <ShieldCheck className="h-3.5 w-3.5" />
              RBAC Verified: {user.role}
            </Badge>
            <Badge variant="brand">{nextPhaseLabel}</Badge>
          </div>

          <h1 className="mt-4 font-display text-3xl font-bold text-ink">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-muted">{subtitle}</p>

          <div className="mt-6 grid gap-4 rounded-2xl border border-line bg-canvas p-5 sm:grid-cols-3">
            <div>
              <p className="text-xs text-ink-soft">Signed in as</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{user.fullName}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Email</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">{user.email}</p>
            </div>
            <div>
              <p className="text-xs text-ink-soft">Phone Verification</p>
              <p className="mt-0.5 text-sm font-semibold text-ink">
                {user.phoneVerified ? 'Verified' : 'Pending OTP'}
              </p>
            </div>
          </div>

          <div className="mt-8">
            <h2 className="font-display text-lg font-semibold text-ink">
              Scheduled Modules for This Workspace
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {upcomingModules.map((mod) => (
                <div
                  key={mod}
                  className="rounded-xl border border-line bg-canvas px-4 py-3 text-sm font-medium text-ink-muted"
                >
                  {mod}
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
