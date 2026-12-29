'use client';

import React, { useState } from 'react';
import { Phone, MessageCircle, MapPin, Clock, CheckCircle2, Send, Mail } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ApiClientError, apiRequest } from '@/lib/api';
import { usePublicConfig } from '@/hooks/usePublicConfig';

export default function ContactPage() {
  const { data: config } = usePublicConfig();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitted(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/public/contact', {
        method: 'POST',
        body: { fullName, email: email || undefined, phone, subject, message },
      });
      setSubmitted(res.message);
      setFullName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        if (err.details && typeof err.details === 'object') {
          setFieldErrors(err.details as Record<string, string[]>);
        }
      } else {
        setError('Could not send your message. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Navbar />
      <main className="flex-1">
        <section className="bg-warm-radial border-b border-line/70 py-14 sm:py-16">
          <div className="bangya-container max-w-3xl">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-700">
              Contact Us
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold text-ink sm:text-5xl">
              We&rsquo;re here to help customers &amp; home cooks
            </h1>
            <p className="mt-3 text-base leading-relaxed text-ink-muted">
              Reach out for subscriptions, kitchen partner onboarding, compliance questions, or
              support—via phone, WhatsApp, or the form below.
            </p>
          </div>
        </section>

        <section className="bangya-container py-14 grid gap-8 lg:grid-cols-12">
          {/* Contact Details from Centralized Config */}
          <div className="lg:col-span-5 space-y-5">
            <div className="rounded-3xl border border-line bg-surface p-7 shadow-warm space-y-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-soft">
                  Leadership &amp; Office
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-ink">
                  {config?.companyName ?? 'BANGYA'}
                </h2>
                <p className="mt-1 text-sm font-medium text-brand-700">
                  {config?.founder.name ?? 'Brijesh Bhardwaj'} ·{' '}
                  {config?.founder.designation ?? 'Founder & CEO'}
                </p>
              </div>

              <div className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Office Address</p>
                    <p className="mt-0.5 text-ink-muted">
                      {config?.office.formatted ?? 'New Ashok Nagar, New Delhi – 110096, India'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Call Support</p>
                    {config ? (
                      <a
                        href={config.contact.telUrl}
                        className="mt-0.5 inline-block font-semibold text-brand-700 hover:underline tabular-nums"
                      >
                        {config.contact.phoneDisplay}
                      </a>
                    ) : (
                      <p className="text-ink-soft">Loading…</p>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Mail className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Support Email</p>
                    <p className="mt-0.5 text-ink-muted">
                      {config?.contact.email ?? 'support@bangya.in'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-sage-700" aria-hidden="true" />
                  <div>
                    <p className="font-semibold text-ink">Customer Support Hours</p>
                    <p className="mt-0.5 text-ink-muted">
                      {config?.contact.supportHours ?? '08:00 AM - 09:00 PM IST'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                {config && (
                  <>
                    <a
                      href={config.whatsapp.clickToChatUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-bold text-[#0b3b1e] transition-colors hover:bg-[#1ebe5a]"
                    >
                      <MessageCircle className="h-4 w-4 fill-current" />
                      WhatsApp Chat
                    </a>
                    <a
                      href={config.contact.telUrl}
                      className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-canvas px-4 text-sm font-semibold text-ink transition-colors hover:bg-sand"
                    >
                      <Phone className="h-4 w-4" />
                      Call Now
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Real API-Backed Contact Form */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-line bg-surface p-7 sm:p-8 shadow-warm">
              <h2 className="font-display text-2xl font-bold text-ink">Send us a message</h2>
              <p className="mt-1 text-sm text-ink-muted">
                Every inquiry is saved securely in the BANGYA database for our support team to review.
              </p>

              {submitted && (
                <div
                  role="status"
                  className="mt-5 flex items-start gap-2.5 rounded-xl border border-sage-100 bg-sage-50 px-4 py-3 text-sm font-medium text-sage-700"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{submitted}</span>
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

              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Full name"
                    name="fullName"
                    placeholder="Your name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    error={fieldErrors.fullName?.[0]}
                    required
                  />
                  <Input
                    label="Phone number"
                    name="phone"
                    type="tel"
                    placeholder="+919876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    error={fieldErrors.phone?.[0]}
                    required
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="Email (optional)"
                    name="email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={fieldErrors.email?.[0]}
                  />
                  <Input
                    label="Subject"
                    name="subject"
                    placeholder="e.g. Monthly plan or Kitchen partnership"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    error={fieldErrors.subject?.[0]}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="contact-message" className="block text-sm font-medium text-ink">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={4}
                    required
                    placeholder="Tell us how we can help you…"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    className="w-full rounded-xl border border-line bg-surface p-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/25"
                  />
                  {fieldErrors.message?.[0] && (
                    <p className="text-xs font-medium text-red-700">{fieldErrors.message[0]}</p>
                  )}
                </div>

                <Button type="submit" size="lg" loading={submitting} rightIcon={<Send className="h-4 w-4" />}>
                  Send Inquiry
                </Button>
              </form>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <MobileBottomNav />
    </>
  );
}
