'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, KeyRound, MailCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { ApiClientError, type AuthUser } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/ui/BrandMark';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

function redirectPathFor(user: AuthUser) {
  if (user.role === 'ADMIN') return '/admin';
  if (user.role === 'PARTNER') return '/partner';
  return '/kitchens';
}

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: authLoading, resolveSession } = useAuth();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [accountMissing, setAccountMissing] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace(redirectPathFor(user));
    }
  }, [authLoading, user, router]);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAccountMissing(false);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          shouldCreateUser: true,
          emailRedirectTo:
            process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ??
            `${window.location.origin}/auth/callback`,
        },
      });
      if (otpError) {
        setError(
          otpError.status === 429
            ? 'Too many code requests. Please wait a few minutes and try again.'
            : 'Unable to send the verification code right now. Please try again.'
        );
        return;
      }
      setCode('');
      setStep('code');
    } catch {
      setError('Unable to send the verification code right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setAccountMissing(false);
    setLoading(true);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: 'email',
      });
      if (verifyError) {
        setError(
          verifyError.status === 429
            ? 'Too many attempts. Please wait a few minutes and try again.'
            : 'That code is invalid or has expired. Request a new code and try again.'
        );
        return;
      }

      const appUser = await resolveSession();
      router.replace(redirectPathFor(appUser));
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'ACCOUNT_NOT_FOUND') {
        setAccountMissing(true);
        setError('No BANGYA account is linked to this email yet.');
      } else if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-warm-radial grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-ink p-12 text-white">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark size={36} />
          <span className="font-display text-xl font-bold">BANGYA</span>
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
            One account for customers, home kitchen partners, and platform operations — protected
            by one-time email codes and strict role-based access control.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-stone-400">
          <ShieldCheck className="h-4 w-4 text-sage-600" />
          Passwordless sign-in with single-use email OTP verification
        </div>
      </div>

      <div className="flex flex-col items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 shadow-warm-lg">
          <Link href="/" className="mb-6 flex items-center gap-2 lg:hidden">
            <BrandMark size={32} />
            <span className="font-display text-lg font-bold text-ink">BANGYA</span>
          </Link>

          <h1 className="font-display text-3xl font-bold text-ink">
            {step === 'email' ? 'Welcome back' : 'Check your inbox'}
          </h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {step === 'email'
              ? 'Sign in with your email — we will send you a one-time code.'
              : (
                <>
                  Enter the 6-digit code we sent to{' '}
                  <span className="font-semibold text-ink">{email.trim().toLowerCase()}</span>.
                </>
              )}
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
              {accountMissing && (
                <>
                  {' '}
                  <Link href="/register" className="font-semibold underline">
                    Create an account
                  </Link>
                </>
              )}
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleSendCode} className="mt-6 space-y-4">
              <Input
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Button
                type="submit"
                className="w-full"
                size="lg"
                loading={loading}
                rightIcon={<MailCheck className="h-4 w-4" />}
              >
                Send verification code
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="mt-6 space-y-4">
              <Input
                label="6-digit verification code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="••••••"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                required
              />
              <Button
                type="submit"
                className="w-full"
                size="lg"
                loading={loading}
                disabled={code.length !== 6}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Verify &amp; sign in
              </Button>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setCode('');
                  setError(null);
                  setAccountMissing(false);
                }}
                className="flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
              >
                <KeyRound className="h-4 w-4" />
                Use a different email
              </button>
            </form>
          )}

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
