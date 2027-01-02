'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { ApiClientError } from '@/lib/api';
import { BrandMark } from '@/components/ui/BrandMark';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const user = await login(identifier.trim(), password);
      if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') router.push('/admin');
      else if (user.role === 'PARTNER' || user.role === 'HOME_CHEF') router.push('/partner');
      else router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-warm-radial grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-ink p-12 text-white">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark size={36} />
          <span className="font-display text-xl font-bold text-brand-400">BANGYA</span>
        </Link>
        <div className="max-w-md">
          <img
            src="/images/north-tiffin.jpg"
            alt="Warm home-style Indian lunch tiffin"
            className="mb-8 aspect-[4/3] w-full rounded-3xl object-cover border border-stone-800 shadow-2xl"
          />
          <h2 className="font-display text-3xl font-bold leading-snug">
            Home-cooked trust, secured by real verification.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-400">
            One account system for customers, home kitchen partners, and platform operations—with
            strict role-based access control and rotating HTTP-only sessions.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-stone-400">
          <ShieldCheck className="h-4 w-4 text-sage-600" />
          Protected with bcrypt hashing, JWT access tokens &amp; rotating refresh cookies
        </div>
      </div>

      <div className="flex flex-col items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 shadow-warm-lg">
          <Link href="/" className="mb-6 flex items-center gap-2 lg:hidden">
            <BrandMark size={32} />
            <span className="font-display text-lg font-bold text-brand-700">BANGYA</span>
          </Link>

          <h1 className="font-display text-3xl font-bold text-ink">Welcome back</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            Sign in to your customer, kitchen partner, or admin account.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <Input
              label="Email or phone number"
              name="identifier"
              type="text"
              autoComplete="username"
              placeholder="you@example.com or +919845000101"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Button
              type="submit"
              className="w-full"
              size="lg"
              loading={loading}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-ink-muted">
            New to BANGYA?{' '}
            <Link href="/register" className="font-semibold text-brand-700 hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
