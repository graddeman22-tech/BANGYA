'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChefHat, Utensils, ArrowRight, MailCheck, KeyRound } from 'lucide-react';
import { phoneRegex } from '@bangya/shared';
import { useAuth } from '@/components/providers/AuthProvider';
import { ApiClientError, apiRequest, type AuthUser } from '@/lib/api';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/ui/BrandMark';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') === 'PARTNER' ? 'PARTNER' : 'CUSTOMER';

  const { resolveSession } = useAuth();
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [role, setRole] = useState<'CUSTOMER' | 'PARTNER'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(false);

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    const trimmedName = fullName.trim();
    const trimmedPhone = phone.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const errors: Record<string, string[]> = {};
    if (trimmedName.length < 2) errors.fullName = ['Please enter your full name'];
    if (!/^\S+@\S+\.\S+$/.test(trimmedEmail)) errors.email = ['Enter a valid email address'];
    if (!phoneRegex.test(trimmedPhone)) {
      errors.phone = ['Enter a valid phone number (e.g. +919876543210)'];
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: trimmedEmail,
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

  const handleVerifyAndCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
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

      const data = await apiRequest<{ user: AuthUser }>('/auth/register/complete', {
        method: 'POST',
        body: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          role,
        },
      });
      await resolveSession().catch(() => data.user);
      if (data.user.role === 'PARTNER') router.push('/partner');
      else router.push('/kitchens');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.details && typeof err.details === 'object') {
          setFieldErrors(err.details as Record<string, string[]>);
        }
      } else {
        setError('Unable to create account. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-warm-radial flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg rounded-3xl border border-line bg-surface p-8 shadow-warm-lg">
        <Link href="/" className="mb-6 flex items-center gap-2.5">
          <BrandMark size={34} />
          <span className="font-display text-lg font-bold text-ink">BANGYA</span>
        </Link>

        <h1 className="font-display text-3xl font-bold text-ink">
          {step === 'details' ? 'Create your account' : 'Verify your email'}
        </h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          {step === 'details'
            ? 'Subscribe to fresh home kitchens or apply to start your own.'
            : (
              <>
                Enter the 6-digit code we sent to{' '}
                <span className="font-semibold text-ink">{email.trim().toLowerCase()}</span> to
                finish creating your account.
              </>
            )}
        </p>

        {step === 'details' && (
          <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account role">
            <button
              type="button"
              role="radio"
              aria-checked={role === 'CUSTOMER'}
              onClick={() => setRole('CUSTOMER')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                role === 'CUSTOMER'
                  ? 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600'
                  : 'border-line bg-canvas hover:bg-sand'
              }`}
            >
              <Utensils className={`h-5 w-5 ${role === 'CUSTOMER' ? 'text-brand-700' : 'text-ink-soft'}`} />
              <span className="mt-2 text-sm font-bold text-ink">I want meals</span>
              <span className="mt-0.5 text-xs text-ink-soft">Customer account</span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={role === 'PARTNER'}
              onClick={() => setRole('PARTNER')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                role === 'PARTNER'
                  ? 'border-brand-600 bg-brand-50/70 ring-1 ring-brand-600'
                  : 'border-line bg-canvas hover:bg-sand'
              }`}
            >
              <ChefHat className={`h-5 w-5 ${role === 'PARTNER' ? 'text-brand-700' : 'text-ink-soft'}`} />
              <span className="mt-2 text-sm font-bold text-ink">I cook from home</span>
              <span className="mt-0.5 text-xs text-ink-soft">Kitchen partner</span>
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
          >
            {error}
          </div>
        )}

        {step === 'details' ? (
          <form onSubmit={handleSendCode} className="mt-6 space-y-4">
            <Input
              label="Full name"
              name="fullName"
              autoComplete="name"
              placeholder="e.g. Priya Nair"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              error={fieldErrors.fullName?.[0]}
              required
            />
            <Input
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="priya@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email?.[0]}
              hint="We will email you a one-time verification code"
              required
            />
            <Input
              label="Mobile number"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+919876543210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone?.[0]}
              hint="Include country code (+91)"
              required
            />

            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={loading}
              rightIcon={<MailCheck className="h-4 w-4" />}
            >
              Send verification code
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyAndCreate} className="mt-6 space-y-4">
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
              size="lg"
              className="w-full"
              loading={loading}
              disabled={code.length !== 6}
              rightIcon={<ArrowRight className="h-4 w-4" />}
            >
              {role === 'PARTNER' ? 'Verify & create Partner account' : 'Verify & create account'}
            </Button>
            <button
              type="button"
              onClick={() => {
                setStep('details');
                setCode('');
                setError(null);
                setFieldErrors({});
              }}
              className="flex w-full items-center justify-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"
            >
              <KeyRound className="h-4 w-4" />
              Change details or resend code
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-ink-muted">
          Already registered?{' '}
          <Link href="/login" className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <RegisterForm />
    </Suspense>
  );
}
