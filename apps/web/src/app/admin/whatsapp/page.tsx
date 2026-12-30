'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MessageSquare,
  Bot,
  AlertTriangle,
  CheckCircle2,
  Send,
  Plus,
  Trash2,
  ArrowLeft,
  ShieldCheck,
  UserCheck,
  Settings2,
  FileText,
  BookOpen,
  ScrollText,
  FlaskConical,
} from 'lucide-react';
import { useAuth } from '@/components/providers/AuthProvider';
import { apiRequest } from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

type Tab = 'conversations' | 'config' | 'faqs' | 'templates';

interface OverviewData {
  connectionStatus: 'CONNECTED' | 'NOT_CONFIGURED';
  apiVersion: string;
  botEnabled: boolean;
  aiEnabled: boolean;
  aiProvider: string;
  externalKeysPresent: Record<string, boolean>;
  businessNumberCheckNote: string;
  metrics: {
    totalConversations: number;
    automatedResponses: number;
    pendingHandovers: number;
    failedDeliveries: number;
    inboundCount: number;
    faqCount: number;
    contactSubmissionsOpen: number;
  };
}

interface BotConfig {
  botEnabled: boolean;
  aiEnabled: boolean;
  aiProvider: string;
  welcomeMessageEn: string;
  welcomeMessageHi: string;
  fallbackMessageEn: string;
  fallbackMessageHi: string;
  humanHandoverMessageEn: string;
  humanHandoverMessageHi: string;
  businessHoursStart: string;
  businessHoursEnd: string;
  autoNotifyOrderConfirm: boolean;
  autoNotifyMealReady: boolean;
  autoNotifyPayment: boolean;
  autoNotifyRenewal: boolean;
}

interface ConversationSummary {
  id: string;
  waId: string;
  profileName: string | null;
  language: string;
  mode: 'AI_ACTIVE' | 'HUMAN_HANDOVER' | 'PAUSED';
  optedIn: boolean;
  lastIntent: string | null;
  unreadCount: number;
  updatedAt: string;
  user: { fullName: string; email: string } | null;
  messages: Array<{ body: string; direction: string; createdAt: string }>;
}

interface ConversationDetail extends Omit<ConversationSummary, 'messages'> {
  messages: Array<{
    id: string;
    direction: string;
    body: string;
    aiGenerated: boolean;
    intentDetected: string | null;
    deliveryStatus: string;
    createdAt: string;
  }>;
}

interface FaqItem {
  id: string;
  questionEn: string;
  questionHi: string | null;
  answerEn: string;
  answerHi: string | null;
  keywords: string[];
  category: string;
  isActive: boolean;
  hitCount: number;
}

interface TemplateItem {
  id: string;
  name: string;
  category: string;
  language: string;
  bodyText: string;
  metaStatus: string;
  triggerEvent: string | null;
}

interface DeliveryLog {
  id: string;
  eventType: string;
  statusCode: number | null;
  errorMessage: string | null;
  createdAt: string;
}

export default function AdminWhatsAppPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();

  const [tab, setTab] = useState<Tab>('conversations');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [simPhone, setSimPhone] = useState('919845000101');
  const [simText, setSimText] = useState('Namaste, mere paas 1 KM mein kaunse kitchen hain?');
  const [notice, setNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);

  const [faqQEn, setFaqQEn] = useState('');
  const [faqQHi, setFaqQHi] = useState('');
  const [faqAEn, setFaqAEn] = useState('');
  const [faqAHi, setFaqAHi] = useState('');
  const [faqKeywords, setFaqKeywords] = useState('');

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  const isAdmin = user?.role === 'ADMIN';

  const overviewQ = useQuery({
    queryKey: ['wa-admin-overview'],
    queryFn: () => apiRequest<OverviewData>('/admin/whatsapp/overview'),
    enabled: isAdmin,
  });

  const configQ = useQuery({
    queryKey: ['wa-admin-config'],
    queryFn: () => apiRequest<BotConfig>('/admin/whatsapp/config'),
    enabled: isAdmin,
  });

  const convsQ = useQuery({
    queryKey: ['wa-admin-convs'],
    queryFn: () => apiRequest<ConversationSummary[]>('/admin/whatsapp/conversations'),
    enabled: isAdmin,
  });

  const convDetailQ = useQuery({
    queryKey: ['wa-admin-conv', selectedConvId],
    queryFn: () => apiRequest<ConversationDetail>(`/admin/whatsapp/conversations/${selectedConvId}`),
    enabled: isAdmin && Boolean(selectedConvId),
  });

  const faqsQ = useQuery({
    queryKey: ['wa-admin-faqs'],
    queryFn: () => apiRequest<FaqItem[]>('/admin/whatsapp/faqs'),
    enabled: isAdmin && tab === 'faqs',
  });

  const templatesQ = useQuery({
    queryKey: ['wa-admin-templates'],
    queryFn: () => apiRequest<TemplateItem[]>('/admin/whatsapp/templates'),
    enabled: isAdmin && tab === 'templates',
  });

  const logsQ = useQuery({
    queryKey: ['wa-admin-logs'],
    queryFn: () => apiRequest<DeliveryLog[]>('/admin/whatsapp/logs'),
    enabled: isAdmin && tab === 'templates',
  });

  const [draftConfig, setDraftConfig] = useState<BotConfig | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (configQ.data && !draftConfig) setDraftConfig(configQ.data);
  }, [configQ.data, draftConfig]);

  const flash = (msg: string) => {
    setErrorNotice(null);
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const flashError = (err: unknown, fallback: string) => {
    setNotice(null);
    setErrorNotice(err instanceof Error ? err.message : fallback);
  };

  const simulateMutation = useMutation({
    mutationFn: (payload: { waId: string; messageType: 'TEXT' | 'LOCATION'; text?: string; lat?: number; lng?: number }) =>
      apiRequest<{ conversationId: string; intent: string }>('/admin/whatsapp/simulate-inbound', {
        method: 'POST',
        body: payload,
      }),
    onSuccess: async (res) => {
      setSelectedConvId(res.conversationId);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wa-admin-overview'] }),
        qc.invalidateQueries({ queryKey: ['wa-admin-convs'] }),
        qc.invalidateQueries({ queryKey: ['wa-admin-conv', res.conversationId] }),
      ]);
      flash(`Simulated inbound message processed (intent: ${res.intent}).`);
    },
    onError: (err) => flashError(err, 'Failed to simulate inbound WhatsApp message.'),
  });

  const takeoverMutation = useMutation({
    mutationFn: (vars: { id: string; mode: 'AI_ACTIVE' | 'HUMAN_HANDOVER' }) =>
      apiRequest(`/admin/whatsapp/conversations/${vars.id}/takeover`, {
        method: 'POST',
        body: { mode: vars.mode },
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wa-admin-overview'] }),
        qc.invalidateQueries({ queryKey: ['wa-admin-convs'] }),
        qc.invalidateQueries({ queryKey: ['wa-admin-conv', selectedConvId] }),
      ]);
      flash('Conversation mode updated.');
    },
    onError: (err) => flashError(err, 'Failed to update conversation mode.'),
  });

  const replyMutation = useMutation({
    mutationFn: (vars: { id: string; body: string }) =>
      apiRequest(`/admin/whatsapp/conversations/${vars.id}/reply`, {
        method: 'POST',
        body: { body: vars.body },
      }),
    onSuccess: async () => {
      setReplyText('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wa-admin-conv', selectedConvId] }),
        qc.invalidateQueries({ queryKey: ['wa-admin-convs'] }),
      ]);
      flash('Admin reply recorded and queued.');
    },
    onError: (err) => flashError(err, 'Failed to send admin reply.'),
  });

  const saveConfigMutation = useMutation({
    mutationFn: (data: Partial<BotConfig>) =>
      apiRequest<BotConfig>('/admin/whatsapp/config', { method: 'PATCH', body: data }),
    onSuccess: async (updated) => {
      setDraftConfig(updated);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['wa-admin-overview'] }),
        qc.invalidateQueries({ queryKey: ['wa-admin-config'] }),
      ]);
      flash('WhatsApp bot & AI configuration saved.');
    },
    onError: (err) => flashError(err, 'Failed to save bot configuration.'),
  });

  const createFaqMutation = useMutation({
    mutationFn: () =>
      apiRequest('/admin/whatsapp/faqs', {
        method: 'POST',
        body: {
          questionEn: faqQEn,
          questionHi: faqQHi || null,
          answerEn: faqAEn,
          answerHi: faqAHi || null,
          keywords: faqKeywords.split(',').map((k) => k.trim()).filter(Boolean),
          category: 'GENERAL',
        },
      }),
    onSuccess: async () => {
      setFaqQEn(''); setFaqQHi(''); setFaqAEn(''); setFaqAHi(''); setFaqKeywords('');
      await qc.invalidateQueries({ queryKey: ['wa-admin-faqs'] });
      await qc.invalidateQueries({ queryKey: ['wa-admin-overview'] });
      flash('FAQ added to live AI knowledge base.');
    },
    onError: (err) => flashError(err, 'Failed to create FAQ.'),
  });

  const deleteFaqMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/admin/whatsapp/faqs/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['wa-admin-faqs'] });
      await qc.invalidateQueries({ queryKey: ['wa-admin-overview'] });
      flash('FAQ removed.');
    },
    onError: (err) => flashError(err, 'Failed to remove FAQ.'),
  });

  if (loading) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-12">
          <div className="h-48 animate-pulse rounded-3xl bg-sand" />
        </main>
      </>
    );
  }

  if (!user || !isAdmin) {
    return (
      <>
        <Navbar />
        <main className="bangya-container flex-1 py-16">
          <div className="max-w-lg rounded-3xl border border-red-200 bg-red-50 p-8">
            <h1 className="font-display text-2xl font-bold text-red-900">Admin access required</h1>
            <p className="mt-2 text-sm text-red-800">
              Sign in with an ADMIN account to manage WhatsApp AI automation.
            </p>
            <Link href="/login" className="mt-5 inline-flex font-semibold text-brand-700 hover:underline">
              Go to login
            </Link>
          </div>
        </main>
      </>
    );
  }

  const ov = overviewQ.data;

  return (
    <>
      <Navbar />
      <main className="bangya-container flex-1 py-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Link href="/admin" className="inline-flex items-center gap-1 text-xs font-semibold text-ink-soft hover:text-ink">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Admin Console
            </Link>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink">
              WhatsApp AI Automation Control Panel
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Official Meta WhatsApp Cloud API ({ov?.apiVersion ?? 'v21.0'}) · Grounded Hindi &amp; English AI · Direct PostgreSQL/PostGIS integration.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={ov?.connectionStatus === 'CONNECTED' ? 'sage' : 'turmeric'}>
              {ov?.connectionStatus === 'CONNECTED' ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              Meta API: {ov?.connectionStatus === 'CONNECTED' ? 'Connected' : 'Credentials Pending'}
            </Badge>
            <Badge variant={ov?.botEnabled ? 'sage' : 'danger'}>
              <Bot className="h-3.5 w-3.5" />
              Bot: {ov?.botEnabled ? 'Active' : 'Paused'}
            </Badge>
          </div>
        </div>

        {notice && (
          <div role="status" className="rounded-xl border border-sage-100 bg-sage-50 px-4 py-3 text-sm font-medium text-sage-700">
            {notice}
          </div>
        )}
        {errorNotice && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            <span>{errorNotice}</span>
            <button type="button" onClick={() => setErrorNotice(null)} className="text-xs font-bold underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Meta Number Registration Guidance Banner */}
        {ov && ov.connectionStatus === 'NOT_CONFIGURED' && (
          <div className="rounded-2xl border border-turmeric-100 bg-turmeric-50 p-5 text-sm text-amber-950">
            <p className="font-bold flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-turmeric-700" />
              Action Required for Live Meta WhatsApp Cloud API Delivery
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900">
              Add <code>WHATSAPP_ACCESS_TOKEN</code>, <code>WHATSAPP_PHONE_NUMBER_ID</code>, and{' '}
              <code>WHATSAPP_APP_SECRET</code> to server-side <code>apps/api/.env</code>.{' '}
              {ov.businessNumberCheckNote} Meanwhile, use the live Simulator below to test real DB-backed Hindi/English flows.
            </p>
          </div>
        )}

        {/* KPI Grid */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
          {[
            { label: 'Conversations', value: ov?.metrics.totalConversations ?? 0 },
            { label: 'AI Auto-Replies', value: ov?.metrics.automatedResponses ?? 0 },
            { label: 'Pending Handovers', value: ov?.metrics.pendingHandovers ?? 0, warn: (ov?.metrics.pendingHandovers ?? 0) > 0 },
            { label: 'Delivery Failures', value: ov?.metrics.failedDeliveries ?? 0, warn: (ov?.metrics.failedDeliveries ?? 0) > 0 },
            { label: 'Active FAQs', value: ov?.metrics.faqCount ?? 0 },
            { label: 'Contact Inquiries', value: ov?.metrics.contactSubmissionsOpen ?? 0 },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-line bg-surface p-4 shadow-warm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                {stat.label}
              </p>
              <p className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${stat.warn ? 'text-brand-700' : 'text-ink'}`}>
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-line pb-3">
          {[
            { key: 'conversations', label: 'Conversations & Test Simulator', icon: MessageSquare },
            { key: 'config', label: 'Bot & AI Settings', icon: Settings2 },
            { key: 'faqs', label: 'Hindi / English FAQs', icon: BookOpen },
            { key: 'templates', label: 'Templates & Logs', icon: ScrollText },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key as Tab)}
                className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors ${
                  tab === t.key ? 'bg-ink text-white' : 'bg-surface border border-line text-ink-muted hover:bg-sand'
                }`}
              >
                <Icon className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Conversations & Simulator */}
        {tab === 'conversations' && (
          <div className="space-y-6">
            {/* Test Simulator */}
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <FlaskConical className="h-4 w-4 text-brand-600" />
                Test Inbound Message Simulator (Real PostgreSQL/PostGIS Pipeline)
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-12">
                <div className="md:col-span-3">
                  <Input
                    placeholder="Phone e.g. 919845000101"
                    value={simPhone}
                    onChange={(e) => setSimPhone(e.target.value)}
                  />
                </div>
                <div className="md:col-span-6">
                  <Input
                    placeholder="Try Hindi/English: Namaste, menu, order status, complaint, STOP..."
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                  />
                </div>
                <div className="md:col-span-3 flex gap-2">
                  <Button
                    className="flex-1"
                    loading={simulateMutation.isPending}
                    onClick={() =>
                      simulateMutation.mutate({ waId: simPhone, messageType: 'TEXT', text: simText })
                    }
                  >
                    Send Test
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() =>
                      simulateMutation.mutate({
                        waId: simPhone,
                        messageType: 'LOCATION',
                        lat: 12.9352,
                        lng: 77.6245,
                      })
                    }
                    title="Simulate Koramangala GPS pin"
                  >
                    Pin
                  </Button>
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* Inbox */}
              <div className="lg:col-span-4 rounded-2xl border border-line bg-surface overflow-hidden shadow-warm">
                <div className="border-b border-line px-4 py-3 text-xs font-bold uppercase tracking-wider text-ink-soft">
                  Recent Conversations ({convsQ.data?.length ?? 0})
                </div>
                <div className="divide-y divide-line max-h-[500px] overflow-y-auto">
                  {convsQ.data?.length ? (
                    convsQ.data.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedConvId(c.id)}
                        className={`w-full p-4 text-left transition-colors hover:bg-canvas ${
                          selectedConvId === c.id ? 'bg-brand-50/60' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-ink truncate">
                            {c.profileName ?? c.user?.fullName ?? `+${c.waId}`}
                          </span>
                          <Badge variant={c.mode === 'HUMAN_HANDOVER' ? 'brand' : 'sage'}>
                            {c.mode === 'HUMAN_HANDOVER' ? 'Handover' : 'AI'}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-soft tabular-nums">
                          +{c.waId} · {c.language} · {c.lastIntent ?? '—'}
                        </p>
                        {c.messages[0] && (
                          <p className="mt-1.5 line-clamp-1 text-xs text-ink-muted">
                            {c.messages[0].body}
                          </p>
                        )}
                      </button>
                    ))
                  ) : (
                    <p className="p-6 text-center text-xs text-ink-soft">
                      No WhatsApp conversations yet. Send a test message above to exercise the live pipeline.
                    </p>
                  )}
                </div>
              </div>

              {/* Message Thread */}
              <div className="lg:col-span-8 rounded-2xl border border-line bg-surface flex flex-col shadow-warm min-h-[420px]">
                {convDetailQ.data ? (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
                      <div>
                        <p className="font-display text-lg font-bold text-ink">
                          {convDetailQ.data.profileName ?? `+${convDetailQ.data.waId}`}
                        </p>
                        <p className="text-xs text-ink-soft">
                          +{convDetailQ.data.waId} · Opted-in: {convDetailQ.data.optedIn ? 'Yes' : 'No (STOP)'} ·
                          Linked: {convDetailQ.data.user ? convDetailQ.data.user.email : 'Not linked'}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={convDetailQ.data.mode === 'HUMAN_HANDOVER' ? 'primary' : 'outline'}
                        leftIcon={convDetailQ.data.mode === 'HUMAN_HANDOVER' ? <Bot className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                        onClick={() =>
                          takeoverMutation.mutate({
                            id: convDetailQ.data!.id,
                            mode: convDetailQ.data!.mode === 'HUMAN_HANDOVER' ? 'AI_ACTIVE' : 'HUMAN_HANDOVER',
                          })
                        }
                      >
                        {convDetailQ.data.mode === 'HUMAN_HANDOVER' ? 'Return to AI' : 'Take Over'}
                      </Button>
                    </div>

                    <div className="flex-1 space-y-3 bg-[#ECE5DD]/35 p-5 max-h-[380px] overflow-y-auto">
                      {convDetailQ.data.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`flex flex-col ${m.direction === 'OUTBOUND' ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[82%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                              m.direction === 'OUTBOUND'
                                ? 'rounded-tr-sm bg-[#DCF8C6] text-ink'
                                : 'rounded-tl-sm bg-white text-ink'
                            }`}
                          >
                            {m.body}
                          </div>
                          <span className="mt-1 text-[10px] text-ink-soft">
                            {m.direction === 'OUTBOUND'
                              ? m.aiGenerated
                                ? 'AI Reply'
                                : 'Admin / System'
                              : 'Customer'}{' '}
                            · {m.intentDetected ?? ''} · {m.deliveryStatus}
                          </span>
                        </div>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!replyText.trim()) return;
                        replyMutation.mutate({ id: convDetailQ.data!.id, body: replyText.trim() });
                      }}
                      className="flex gap-2 border-t border-line p-4"
                    >
                      <Input
                        placeholder="Write manual admin reply…"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                      />
                      <Button type="submit" loading={replyMutation.isPending} leftIcon={<Send className="h-4 w-4" />}>
                        Send
                      </Button>
                    </form>
                  </>
                ) : (
                  <div className="flex flex-1 items-center justify-center p-10 text-sm text-ink-soft">
                    Select a conversation on the left to inspect history, toggle AI handover, or reply.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Bot & AI Config */}
        {tab === 'config' && !draftConfig && (
          <div className="rounded-3xl border border-line bg-surface p-8 text-center text-sm text-ink-muted shadow-warm">
            {configQ.isError
              ? 'Could not load WhatsApp bot configuration. Please refresh and try again.'
              : 'Loading bot & AI configuration…'}
          </div>
        )}
        {tab === 'config' && draftConfig && (
          <div className="rounded-3xl border border-line bg-surface p-7 shadow-warm space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas p-4 cursor-pointer">
                <span className="text-sm font-semibold text-ink">Bot Enabled</span>
                <input
                  type="checkbox"
                  checked={draftConfig.botEnabled}
                  onChange={(e) => setDraftConfig({ ...draftConfig, botEnabled: e.target.checked })}
                  className="h-5 w-5 accent-brand-600"
                />
              </label>
              <label className="flex items-center justify-between rounded-2xl border border-line bg-canvas p-4 cursor-pointer">
                <span className="text-sm font-semibold text-ink">AI Responses Enabled</span>
                <input
                  type="checkbox"
                  checked={draftConfig.aiEnabled}
                  onChange={(e) => setDraftConfig({ ...draftConfig, aiEnabled: e.target.checked })}
                  className="h-5 w-5 accent-brand-600"
                />
              </label>
              <div className="rounded-2xl border border-line bg-canvas p-3">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-ink-soft">
                  AI Provider
                </label>
                <select
                  value={draftConfig.aiProvider}
                  onChange={(e) => setDraftConfig({ ...draftConfig, aiProvider: e.target.value })}
                  className="mt-1 w-full bg-transparent text-sm font-semibold text-ink focus:outline-none"
                >
                  <option value="grounded">Grounded DB Engine (No API key needed)</option>
                  <option value="gemini">Google Gemini (Requires GEMINI_API_KEY)</option>
                  <option value="openai">OpenAI (Requires OPENAI_API_KEY)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink">Welcome Message (English)</label>
                <textarea
                  rows={4}
                  value={draftConfig.welcomeMessageEn}
                  onChange={(e) => setDraftConfig({ ...draftConfig, welcomeMessageEn: e.target.value })}
                  className="w-full rounded-xl border border-line bg-surface p-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink">Welcome Message (Hindi)</label>
                <textarea
                  rows={4}
                  value={draftConfig.welcomeMessageHi}
                  onChange={(e) => setDraftConfig({ ...draftConfig, welcomeMessageHi: e.target.value })}
                  className="w-full rounded-xl border border-line bg-surface p-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink">Human Handover Message (English)</label>
                <textarea
                  rows={3}
                  value={draftConfig.humanHandoverMessageEn}
                  onChange={(e) => setDraftConfig({ ...draftConfig, humanHandoverMessageEn: e.target.value })}
                  className="w-full rounded-xl border border-line bg-surface p-3 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-ink">Human Handover Message (Hindi)</label>
                <textarea
                  rows={3}
                  value={draftConfig.humanHandoverMessageHi}
                  onChange={(e) => setDraftConfig({ ...draftConfig, humanHandoverMessageHi: e.target.value })}
                  className="w-full rounded-xl border border-line bg-surface p-3 text-sm"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink-soft mb-3">
                Automated WhatsApp Notification Triggers
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { key: 'autoNotifyOrderConfirm', label: 'Order Confirmation' },
                  { key: 'autoNotifyMealReady', label: 'Meal Ready for Pickup' },
                  { key: 'autoNotifyPayment', label: 'Payment Confirmed' },
                  { key: 'autoNotifyRenewal', label: 'Renewal Reminder' },
                ].map((n) => (
                  <label key={n.key} className="flex items-center justify-between rounded-xl border border-line bg-canvas px-4 py-3 text-xs font-semibold cursor-pointer">
                    <span>{n.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(draftConfig[n.key as keyof BotConfig])}
                      onChange={(e) => setDraftConfig({ ...draftConfig, [n.key]: e.target.checked })}
                      className="h-4 w-4 accent-brand-600"
                    />
                  </label>
                ))}
              </div>
            </div>

            <Button
              loading={saveConfigMutation.isPending}
              onClick={() => saveConfigMutation.mutate(draftConfig)}
            >
              Save Bot Configuration
            </Button>
          </div>
        )}

        {/* TAB 3: FAQs Manager */}
        {tab === 'faqs' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 rounded-2xl border border-line bg-surface p-6 shadow-warm space-y-4">
              <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
                <Plus className="h-4 w-4 text-brand-600" /> Add Bilingual FAQ
              </h2>
              <Input label="Question (English)" value={faqQEn} onChange={(e) => setFaqQEn(e.target.value)} />
              <Input label="Question (Hindi, optional)" value={faqQHi} onChange={(e) => setFaqQHi(e.target.value)} />
              <div className="space-y-1">
                <label className="text-sm font-medium text-ink">Answer (English)</label>
                <textarea rows={3} value={faqAEn} onChange={(e) => setFaqAEn(e.target.value)} className="w-full rounded-xl border border-line p-3 text-sm" />
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium text-ink">Answer (Hindi, optional)</label>
                <textarea rows={3} value={faqAHi} onChange={(e) => setFaqAHi(e.target.value)} className="w-full rounded-xl border border-line p-3 text-sm" />
              </div>
              <Input
                label="Match keywords (comma separated)"
                placeholder="e.g. refund, cancel, रिफंड"
                value={faqKeywords}
                onChange={(e) => setFaqKeywords(e.target.value)}
              />
              <Button
                className="w-full"
                loading={createFaqMutation.isPending}
                onClick={() => createFaqMutation.mutate()}
                disabled={!faqQEn.trim() || !faqAEn.trim()}
              >
                Save FAQ
              </Button>
            </div>

            <div className="lg:col-span-7 space-y-3">
              {faqsQ.data?.map((faq) => (
                <div key={faq.id} className="rounded-2xl border border-line bg-surface p-5 shadow-warm">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="neutral">{faq.category}</Badge>
                        <span className="text-[11px] text-ink-soft tabular-nums">{faq.hitCount} matches</span>
                      </div>
                      <h3 className="mt-2 font-semibold text-sm text-ink">{faq.questionEn}</h3>
                      <p className="mt-1 text-xs text-ink-muted">{faq.answerEn}</p>
                      {faq.answerHi && <p className="mt-1.5 text-xs text-brand-800">{faq.answerHi}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteFaqMutation.mutate(faq.id)}
                      className="rounded-lg p-2 text-ink-soft hover:bg-red-50 hover:text-red-700"
                      aria-label="Delete FAQ"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: Templates & Delivery Logs */}
        {tab === 'templates' && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-ink flex items-center gap-2">
                <FileText className="h-5 w-5 text-brand-600" /> WhatsApp Message Templates
              </h2>
              {templatesQ.data?.map((tpl) => (
                <div key={tpl.id} className="rounded-2xl border border-line bg-surface p-4 shadow-warm">
                  <div className="flex items-center justify-between">
                    <code className="text-xs font-bold text-ink">{tpl.name}</code>
                    <Badge variant={tpl.metaStatus === 'APPROVED' ? 'sage' : 'turmeric'}>{tpl.metaStatus}</Badge>
                  </div>
                  <p className="mt-2 text-xs text-ink-muted">{tpl.bodyText}</p>
                  <p className="mt-1.5 text-[10px] text-ink-soft">
                    Trigger: {tpl.triggerEvent ?? 'Manual'} · Category: {tpl.category} · Lang: {tpl.language}
                  </p>
                </div>
              ))}
            </div>

            <div className="lg:col-span-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-ink">Delivery &amp; Webhook Logs</h2>
              <div className="rounded-2xl border border-line bg-surface divide-y divide-line shadow-warm max-h-[500px] overflow-y-auto">
                {logsQ.data?.length ? (
                  logsQ.data.map((log) => (
                    <div key={log.id} className="p-3.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-ink">{log.eventType}</span>
                        <span className="text-ink-soft">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                      {log.errorMessage && <p className="mt-1 text-red-700">{log.errorMessage}</p>}
                    </div>
                  ))
                ) : (
                  <p className="p-6 text-center text-xs text-ink-soft">No delivery events logged yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
