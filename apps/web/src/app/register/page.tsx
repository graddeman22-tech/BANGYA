'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ChefHat, Utensils, ArrowRight } from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { ApiClientError } from '@/lib/api';
import { BrandMark } from '@/components/ui/BrandMark';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role') === 'PARTNER' ? 'PARTNER' : 'CUSTOMER';

  const { register } = useAuth();
  const [role, setRole] = useState<'CUSTOMER' | 'PARTNER'>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setLoading(true);
    try {
      const user = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        role,
      });
      if (user.role === 'PARTNER') router.push('/partner');
      else router.push('/dashboard');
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
          <span className="font-display text-lg font-bold text-brand-700">BANGYA</span>
        </Link>

        <h1 className="font-display text-3xl font-bold text-ink">Create your account</h1>
        <p className="mt-1.5 text-sm text-ink-muted">
          Subscribe to fresh home kitchens or apply to start your own.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account role">
          <button
            type="button"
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
            label="Full name"
            name="fullName"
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
            placeholder="priya@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email?.[0]}
            required
          />
          <Input
            label="Mobile number"
            name="phone"
            type="tel"
            placeholder="+919876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone?.[0]}
            hint="Include country code (+91)"
            required
          />
          <Input
            label="Password"
            name="password"
            type="password"
            placeholder="At least 8 chars with letter & number"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password?.[0]}
            required
          />

          <Button
            type="submit"
            size="lg"
            className="w-full"
            loading={loading}
            rightIcon={<ArrowRight className="h-4 w-4" />}
          >
            {role === 'PARTNER' ? 'Create Partner Account' : 'Create Customer Account'}
          </Button>
        </form>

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
