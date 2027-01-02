'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Moon,
  Sun,
  Brain,
  Bell,
  CalendarDays,
  Activity,
  Trash2,
  Plus,
  ArrowLeft,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  XCircle,
  Square,
  SlidersHorizontal,
  X,
  Pencil,
  Check,
} from 'lucide-react';
import { formatINR } from '@bangya/shared';
import { apiRequest } from '@/lib/api';
import { useAuth } from '@/components/providers/AuthProvider';
import { VoiceWaveform } from '@/components/ai/VoiceWaveform';
import type { AvatarState } from '@/components/ai/AvatarScene3D';

const AvatarScene3D = dynamic(
  () => import('@/components/ai/AvatarScene3D').then((m) => m.AvatarScene3D),
  { ssr: false }
);

interface AiMemoryItem {
  id: string;
  key: string;
  label: string;
  value: string;
  category: 'PREFERENCE' | 'TIMING' | 'KITCHEN' | 'DIET' | 'NOTIFICATION';
}

interface AiMessageItem {
  id: string;
  sender: 'USER' | 'ASSISTANT' | 'SYSTEM';
  text: string;
  language: string;
  intent: string | null;
  actionType: string | null;
  createdAt: string;
}

interface BootstrapResponse {
  user: { id: string; fullName: string; email: string; role: string; personaRole: 'CUSTOMER' | 'PARTNER' };
  conversation: { id: string; personaRole: 'CUSTOMER' | 'PARTNER'; messages: AiMessageItem[] };
  memories: AiMemoryItem[];
  notifications: Array<{ id: string; title: string; body: string; type: string; createdAt: string }>;
  activityLogs: Array<{ id: string; action: string; summary: string; status: string; channel: string; createdAt: string }>;
  pendingActions: Array<{ id: string; toolName: string; summary: string; expiresAt: string }>;
  roleData: {
    upcomingOrders?: Array<{
      id: string;
      orderCode: string;
      kitchenName: string;
      itemTitle: string;
      serviceDate: string;
      slotType: string;
      pickupWindow: string;
      prepStatus: string;
    }>;
    subscriptions?: Array<{
      id: string;
      code: string;
      kitchenName: string;
      planType: string;
      slotType: string;
      status: string;
      endDate: string;
    }>;
    kitchens?: Array<{ id: string; name: string; status: string; locality: string }>;
    todayOrders?: Array<{
      id: string;
      orderCode: string;
      customerName: string;
      itemTitle: string;
      slotType: string;
      pickupWindow: string;
      prepStatus: string;
    }>;
    tomorrowSchedule?: {
      totalMeals: number;
      orders: Array<{ id: string; customerName: string; itemTitle: string; slotType: string }>;
    };
    earningsSummary?: Array<{ type: string; amountPaise: number }>;
  };
}

interface AiReplyResponse {
  conversationId: string;
  reply: string;
  language: string;
  intent: string;
  actionType: string | null;
  actionStatus: string;
  avatarState: 'SPEAKING' | 'SUCCESS' | 'ERROR';
  pendingAction: { id: string; summary: string; toolName: string } | null;
}

type SpeechRecCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const STATE_LABELS: Record<AvatarState, { label: string; color: string }> = {
  IDLE: { label: 'Ready', color: 'text-violet-200 border-violet-400/30 bg-violet-500/15' },
  LISTENING: { label: 'Listening…', color: 'text-sky-200 border-sky-400/40 bg-sky-500/20' },
  THINKING: { label: 'Processing…', color: 'text-fuchsia-200 border-fuchsia-400/40 bg-fuchsia-500/20' },
  SPEAKING: { label: 'Speaking', color: 'text-violet-100 border-violet-300/40 bg-violet-500/25' },
  SUCCESS: { label: 'Action Complete', color: 'text-emerald-200 border-emerald-400/40 bg-emerald-500/20' },
  ERROR: { label: 'Attention', color: 'text-amber-200 border-amber-400/40 bg-amber-500/20' },
  SLEEP: { label: 'Sleep (Eco)', color: 'text-purple-300 border-purple-500/30 bg-purple-900/40' },
};

export default function BangyaAiPage() {
  const { user, loading: authLoading } = useAuth();
  const qc = useQueryClient();

  const [avatarState, setAvatarState] = useState<AvatarState>('IDLE');
  const [avatarMode, setAvatarMode] = useState<'GLB_ARKIT' | 'PROCEDURAL_3D' | 'FALLBACK_2D'>('PROCEDURAL_3D');
  const [ecoMode, setEcoMode] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('hi-IN');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [micConsent, setMicConsent] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [speechPulse, setSpeechPulse] = useState(0);
  const [inputText, setInputText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [lastCaption, setLastCaption] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileSheet, setMobileSheet] = useState<'NONE' | 'CONTEXT' | 'MEMORY'>('NONE');

  // Memory add/edit form
  const [memLabel, setMemLabel] = useState('');
  const [memValue, setMemValue] = useState('');
  const [memCategory, setMemCategory] = useState<AiMemoryItem['category']>('PREFERENCE');
  const [editingMemId, setEditingMemId] = useState<string | null>(null);
  const [editMemVal, setEditMemVal] = useState('');

  const recognitionRef = useRef<InstanceType<SpeechRecCtor> | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micRafRef = useRef<number>(0);
  const speechIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const bootstrapQ = useQuery({
    queryKey: ['bangya-ai-context'],
    queryFn: () => apiRequest<BootstrapResponse>('/ai/context'),
    enabled: Boolean(user),
    refetchInterval: 20_000,
  });

  const data = bootstrapQ.data;
  const isPartner = user?.role === 'PARTNER';

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (speechIntervalRef.current) {
      clearInterval(speechIntervalRef.current);
      speechIntervalRef.current = null;
    }
    setSpeechPulse(0);
    setAudioLevel(0);
    setAvatarState((prev) => (prev === 'SPEAKING' ? 'IDLE' : prev));
  }, []);

  const stopListening = useCallback(() => {
    try { recognitionRef.current?.stop(); } catch {}
    recognitionRef.current = null;
    if (micRafRef.current) cancelAnimationFrame(micRafRef.current);
    audioStreamRef.current?.getTracks().forEach((t) => t.stop());
    audioStreamRef.current = null;
    void audioCtxRef.current?.close();
    audioCtxRef.current = null;
    setAudioLevel(0);
    setInterimText('');
    setAvatarState((prev) => (prev === 'LISTENING' ? 'IDLE' : prev));
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  const speakText = useCallback(
    (text: string, lang: string, finalState: AvatarState) => {
      setLastCaption(text);
      if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setAvatarState(finalState);
        if (finalState === 'SUCCESS' || finalState === 'ERROR') {
          setTimeout(() => setAvatarState((s) => (s === finalState ? 'IDLE' : s)), 3200);
        }
        return;
      }

      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/[•→]/g, ' '));
      utter.lang = lang === 'HI' || lang === 'HINGLISH' ? 'hi-IN' : 'en-IN';
      utter.rate = 0.98;
      utter.pitch = 1.02;

      const voices = window.speechSynthesis.getVoices();
      const matched =
        voices.find((v) => v.lang.toLowerCase() === utter.lang.toLowerCase()) ??
        voices.find((v) => v.lang.toLowerCase().startsWith(utter.lang.slice(0, 2).toLowerCase()));
      if (matched) utter.voice = matched;

      utter.onstart = () => {
        setAvatarState('SPEAKING');
        if (speechIntervalRef.current) clearInterval(speechIntervalRef.current);
        speechIntervalRef.current = setInterval(() => {
          const p = 0.25 + Math.random() * 0.72;
          setSpeechPulse(p);
          setAudioLevel(p * 0.85);
        }, 120);
      };

      utter.onboundary = () => {
        setSpeechPulse(0.92);
        setAudioLevel(0.8);
      };

      const finish = () => {
        if (speechIntervalRef.current) {
          clearInterval(speechIntervalRef.current);
          speechIntervalRef.current = null;
        }
        setSpeechPulse(0);
        setAudioLevel(0);
        setAvatarState(finalState === 'SPEAKING' ? 'IDLE' : finalState);
        if (finalState === 'SUCCESS' || finalState === 'ERROR') {
          setTimeout(() => setAvatarState((s) => (s === finalState ? 'IDLE' : s)), 3200);
        }
      };

      utter.onend = finish;
      utter.onerror = finish;
      window.speechSynthesis.speak(utter);
    },
    [ttsEnabled]
  );

  const sendMutation = useMutation({
    mutationFn: (vars: { text: string; channel: 'VOICE' | 'TEXT' }) =>
      apiRequest<AiReplyResponse>('/ai/message', {
        method: 'POST',
        body: { ...vars, conversationId: data?.conversation.id },
      }),
    onMutate: () => {
      setErrorBanner(null);
      setAvatarState('THINKING');
    },
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['bangya-ai-context'] });
      speakText(res.reply, res.language, res.avatarState);
    },
    onError: (err) => {
      setAvatarState('ERROR');
      setErrorBanner(err instanceof Error ? err.message : 'Unable to reach BANGYA AI backend.');
      setTimeout(() => setAvatarState('IDLE'), 3000);
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (vars: { id: string; decision: 'CONFIRM' | 'CANCEL' }) =>
      apiRequest<{ status: string; avatarState: AvatarState; message: string }>(
        `/ai/actions/${vars.id}/confirm`,
        { method: 'POST', body: { decision: vars.decision } }
      ),
    onSuccess: async (res) => {
      await qc.invalidateQueries({ queryKey: ['bangya-ai-context'] });
      speakText(res.message, 'EN', res.avatarState);
    },
    onError: (err) => {
      setAvatarState('ERROR');
      setErrorBanner(err instanceof Error ? err.message : 'Confirmation failed.');
    },
  });

  const addMemoryMutation = useMutation({
    mutationFn: () =>
      apiRequest('/ai/memories', {
        method: 'POST',
        body: {
          key: memLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'pref',
          label: memLabel.trim(),
          value: memValue.trim(),
          category: memCategory,
        },
      }),
    onSuccess: async () => {
      setMemLabel('');
      setMemValue('');
      await qc.invalidateQueries({ queryKey: ['bangya-ai-context'] });
    },
    onError: (err) => setErrorBanner(err instanceof Error ? err.message : 'Could not save memory.'),
  });

  const updateMemoryMutation = useMutation({
    mutationFn: (vars: { id: string; value: string }) =>
      apiRequest(`/ai/memories/${vars.id}`, { method: 'PATCH', body: { value: vars.value } }),
    onSuccess: async () => {
      setEditingMemId(null);
      setEditMemVal('');
      await qc.invalidateQueries({ queryKey: ['bangya-ai-context'] });
    },
    onError: (err) => setErrorBanner(err instanceof Error ? err.message : 'Could not update memory.'),
  });

  const deleteMemoryMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/ai/memories/${id}`, { method: 'DELETE' }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['bangya-ai-context'] });
    },
  });

  const clearHistoryMutation = useMutation({
    mutationFn: () => apiRequest('/ai/conversation', { method: 'DELETE' }),
    onSuccess: async () => {
      setLastCaption('');
      await qc.invalidateQueries({ queryKey: ['bangya-ai-context'] });
    },
  });

  const handleStartListening = async () => {
    if (!user) return;
    stopSpeaking();
    setErrorBanner(null);

    if (avatarState === 'LISTENING') {
      stopListening();
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecCtor;
      webkitSpeechRecognition?: SpeechRecCtor;
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorBanner(
        'Browser speech recognition is not supported here. Use Chrome/Edge or type below in Hindi or English.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicConsent(true);
      audioStreamRef.current = stream;

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      src.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      const tickMic = () => {
        analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((s, v) => s + v, 0) / Math.max(buf.length, 1);
        setAudioLevel(Math.min(1, avg / 110));
        micRafRef.current = requestAnimationFrame(tickMic);
      };
      micRafRef.current = requestAnimationFrame(tickMic);
    } catch {
      setErrorBanner('Microphone permission was denied. You can still type naturally in Hindi or English.');
      return;
    }

    const rec = new SpeechRec();
    rec.lang = voiceLang;
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event) => {
      let transcript = '';
      let isFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
        if (event.results[i].isFinal) isFinal = true;
      }
      setInterimText(transcript);
      if (isFinal && transcript.trim()) {
        stopListening();
        sendMutation.mutate({ text: transcript.trim(), channel: 'VOICE' });
      }
    };

    rec.onerror = (ev) => {
      stopListening();
      if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setAvatarState('ERROR');
        setErrorBanner(`Voice input error (${ev.error}). Please try again or type below.`);
      }
    };

    rec.onend = () => {
      stopListening();
    };

    recognitionRef.current = rec;
    setAvatarState('LISTENING');
    rec.start();
  };

  const quickPrompts = isPartner
    ? [
        'BANGYA, Brijesh ka khana ready hai.',
        'BANGYA, kal ka cooking schedule batao.',
        'Aaj ke incoming orders dikhao.',
        'Check my earnings summary.',
      ]
    : [
        'BANGYA, mera khana ready hua kya?',
        'BANGYA, kitchen partner ko bata do main 15 minute late hoon.',
        'Show my active subscription.',
        'Pause tomorrow meal.',
      ];

  const stateBadge = STATE_LABELS[avatarState];

  const shortStatus = (s: string) =>
    s === 'READY_FOR_PICKUP' ? 'READY' : s === 'SCHEDULED' ? 'SCHEDULED' : s === 'PREPARING' ? 'PREPARING' : s;

  return (
    <div className="relative min-h-screen lg:h-screen overflow-x-hidden lg:overflow-hidden bg-[radial-gradient(ellipse_at_top,#25104b_0%,#110824_45%,#06030d_100%)] text-violet-50 flex flex-col">
      {/* Ambient background glow orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-sky-500/15 blur-[120px]" />
        <div className="absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-fuchsia-700/15 blur-[120px]" />
      </div>

      {/* Top Glass Header */}
      <header className="relative z-20 shrink-0 flex items-center justify-between gap-3 border-b border-violet-300/10 bg-[#0b0519]/60 px-4 py-2.5 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-300/15 bg-white/5 px-3 text-xs font-semibold text-violet-200 hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">BANGYA Home</span>
          </Link>
          <div>
            <p className="font-display text-base font-bold tracking-tight text-white flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-sky-400" />
              BANGYA AI
            </p>
            <p className="text-[10px] font-medium tracking-wide text-violet-300/80">
              {user
                ? `${isPartner ? 'Kitchen Partner' : 'Customer'} Companion · ${user.fullName}`
                : 'Personal 3D Voice Companion'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${stateBadge.color}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${avatarState === 'LISTENING' ? 'bg-sky-300 animate-pulse' : avatarState === 'SUCCESS' ? 'bg-emerald-300' : avatarState === 'ERROR' ? 'bg-amber-300' : 'bg-violet-300'}`} />
            {stateBadge.label}
          </span>

          <button
            type="button"
            onClick={() => setVoiceLang((l) => (l === 'hi-IN' ? 'en-IN' : 'hi-IN'))}
            className="hidden h-8 items-center rounded-lg border border-violet-300/20 bg-white/5 px-2.5 text-[11px] font-semibold text-violet-200 hover:bg-white/10 sm:inline-flex"
            title="Switch voice recognition language"
          >
            {voiceLang === 'hi-IN' ? 'हिंदी / EN' : 'EN / हिंदी'}
          </button>

          <button
            type="button"
            onClick={() => setTtsEnabled((v) => !v)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-violet-300/20 bg-white/5 text-violet-200 hover:bg-white/10"
            aria-label={ttsEnabled ? 'Mute spoken responses' : 'Unmute spoken responses'}
          >
            {ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !ecoMode;
              setEcoMode(next);
              setAvatarState(next ? 'SLEEP' : 'IDLE');
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-violet-300/20 bg-white/5 text-violet-200 hover:bg-white/10"
            aria-label={ecoMode ? 'Wake avatar' : 'Sleep low-power mode'}
            title={ecoMode ? 'Wake from sleep mode' : 'Sleep / low-power mode'}
          >
            {ecoMode ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Three-Column Stage */}
      <main className="relative z-10 flex flex-1 flex-col lg:grid lg:grid-cols-12 lg:gap-4 px-4 py-3 sm:px-6 min-h-0 overflow-hidden">
        {/* LEFT GLASS PANEL: Schedule, Orders & Live Activity (Desktop) */}
        <aside className="ai-scroll hidden lg:flex lg:col-span-3 flex-col gap-3.5 overflow-y-auto pr-1 pb-2 min-h-0">
          {user && data ? (
            <>
              <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-4 backdrop-blur-xl">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <CalendarDays className="h-4 w-4 text-sky-400" />
                  {isPartner ? "Today's Kitchen Workload" : 'My Active Meals'}
                </p>
                <div className="mt-3 space-y-2.5 text-xs">
                  {isPartner ? (
                    data.roleData.todayOrders?.length ? (
                      data.roleData.todayOrders.map((o) => (
                        <div key={o.id} className="rounded-2xl border border-white/10 bg-black/25 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-white truncate">{o.customerName}</span>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                o.prepStatus === 'READY_FOR_PICKUP'
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-violet-500/25 text-violet-200'
                              }`}
                            >
                              {shortStatus(o.prepStatus)}
                            </span>
                          </div>
                          <p className="mt-1 text-violet-200/80">{o.itemTitle}</p>
                          <p className="mt-0.5 text-[10px] text-violet-300/60">
                            {o.slotType} · Pickup {o.pickupWindow}
                          </p>
                        </div>
                      ))
                    ) : (
                      <p className="text-violet-300/70">No active orders for today.</p>
                    )
                  ) : data.roleData.upcomingOrders?.length ? (
                    data.roleData.upcomingOrders.slice(0, 4).map((o) => (
                      <div key={o.id} className="rounded-2xl border border-white/10 bg-black/25 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-white truncate">{o.kitchenName}</span>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              o.prepStatus === 'READY_FOR_PICKUP'
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-sky-500/20 text-sky-200'
                            }`}
                          >
                            {shortStatus(o.prepStatus)}
                          </span>
                        </div>
                        <p className="mt-1 text-violet-200/80">{o.itemTitle}</p>
                        <p className="mt-0.5 text-[10px] text-violet-300/60">
                          {o.serviceDate} · {o.pickupWindow}
                        </p>
                      </div>
                    ))
                  ) : (
                    <p className="text-violet-300/70">No upcoming meals yet.</p>
                  )}
                </div>
              </div>

              {isPartner && (
                <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-5 backdrop-blur-xl">
                  <p className="text-xs font-bold uppercase tracking-wider text-violet-300">
                    Tomorrow&rsquo;s Schedule ({data.roleData.tomorrowSchedule?.totalMeals ?? 0})
                  </p>
                  <div className="mt-2.5 space-y-2 text-xs text-violet-200/85">
                    {data.roleData.tomorrowSchedule?.orders.map((o) => (
                      <p key={o.id} className="rounded-xl bg-black/20 px-3 py-2">
                        <strong className="text-white">{o.customerName}</strong> — {o.itemTitle}
                      </p>
                    ))}
                  </div>
                  {data.roleData.earningsSummary && data.roleData.earningsSummary.length > 0 && (
                    <div className="mt-3 border-t border-white/10 pt-3 text-xs">
                      {data.roleData.earningsSummary.map((e) => (
                        <p key={e.type} className="flex justify-between">
                          <span className="text-violet-300">{e.type}</span>
                          <span className="font-bold text-white tabular-nums">{formatINR(e.amountPaise)}</span>
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-5 backdrop-blur-xl">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <Activity className="h-4 w-4 text-fuchsia-400" />
                  Live AI Activity
                </p>
                <div className="mt-3 space-y-2 text-[11px]">
                  {data.activityLogs.length ? (
                    data.activityLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="rounded-xl bg-black/20 px-3 py-2">
                        <p className="font-semibold text-violet-100">{log.action}</p>
                        <p className="text-violet-300/75 line-clamp-2">{log.summary}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-violet-300/60">No actions recorded yet.</p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-5 text-xs text-violet-200/80 backdrop-blur-xl">
              <p className="font-semibold text-white">Role-Scoped Companion</p>
              <p className="mt-2 leading-relaxed">
                Sign in as a Customer or Kitchen Partner to unlock your real orders, cooking
                schedule, voice actions, and isolated personal memory.
              </p>
            </div>
          )}
        </aside>

        {/* CENTER STAGE: 3D Human-Like Avatar */}
        <section className="relative flex flex-1 flex-col items-center justify-between lg:col-span-6 min-h-0 overflow-hidden">
          <div className="text-center shrink-0">
            <h1 className="font-display text-2xl font-bold text-white sm:text-3xl">
              {user ? `Namaste, ${user.fullName.split(' ')[0]}` : 'Meet BANGYA AI'}
            </h1>
            <p className="mt-0.5 text-xs text-violet-300/85">
              {avatarMode === 'GLB_ARKIT'
                ? 'ARKit/Oculus GLB 3D Avatar Active'
                : avatarMode === 'FALLBACK_2D'
                  ? 'Lightweight 2D Holographic Fallback'
                  : 'Procedural 3D Companion · GLB lip-sync slot ready (/models/bangya-avatar.glb)'}
            </p>
          </div>

          <div className="relative flex-1 w-full min-h-[240px] max-h-[380px] xl:max-h-[460px]">
            <AvatarScene3D
              state={avatarState}
              audioLevel={audioLevel}
              speechPulse={speechPulse}
              ecoMode={ecoMode}
              onModeDetected={setAvatarMode}
            />
          </div>

          {/* Live Caption & Waveform */}
          <div className="w-full max-w-xl shrink-0 space-y-2 text-center pb-1">
            <VoiceWaveform state={avatarState} level={audioLevel} />

            {(interimText || lastCaption) && (
              <div className="ai-scroll mx-auto max-h-24 overflow-y-auto max-w-lg rounded-2xl border border-violet-300/20 bg-black/45 px-4 py-2 text-xs sm:text-sm leading-relaxed text-violet-50 backdrop-blur-xl whitespace-pre-wrap">
                {interimText ? <span className="italic text-sky-200">{interimText}</span> : lastCaption}
              </div>
            )}

            {/* Pending Confirmation Guardrail */}
            {data?.pendingActions && data.pendingActions.length > 0 && (
              <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/40 bg-amber-950/60 p-3 text-left backdrop-blur-xl">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  Confirmation Required
                </p>
                <p className="mt-0.5 text-xs sm:text-sm text-white">{data.pendingActions[0].summary}</p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      confirmMutation.mutate({ id: data.pendingActions[0].id, decision: 'CONFIRM' })
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      confirmMutation.mutate({ id: data.pendingActions[0].id, decision: 'CANCEL' })
                    }
                    className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel
                  </button>
                </div>
              </div>
            )}

            {errorBanner && (
              <div role="alert" className="mx-auto max-w-lg rounded-xl border border-amber-400/40 bg-amber-950/60 px-4 py-2 text-xs text-amber-100">
                {errorBanner}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT GLASS PANEL: Personal Memory & Notifications (Desktop) */}
        <aside className="ai-scroll hidden lg:flex lg:col-span-3 flex-col gap-3.5 overflow-y-auto pr-1 pb-2 min-h-0">
          {user && data ? (
            <>
              <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                    <Brain className="h-4 w-4 text-violet-400" />
                    Personal Memory
                  </p>
                  <ShieldCheck className="h-4 w-4 text-emerald-400" aria-label="Private per-user storage" />
                </div>
                <div className="mt-3 space-y-2">
                  {data.memories.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-start justify-between gap-2 rounded-2xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-300">
                          {m.label}
                        </p>
                        {editingMemId === m.id ? (
                          <div className="mt-1 flex items-center gap-1">
                            <input
                              value={editMemVal}
                              onChange={(e) => setEditMemVal(e.target.value)}
                              className="h-7 flex-1 rounded-lg border border-violet-400/50 bg-black/40 px-2 text-xs text-white focus:outline-none"
                              aria-label={`Edit value for ${m.label}`}
                            />
                            <button
                              type="button"
                              onClick={() => updateMemoryMutation.mutate({ id: m.id, value: editMemVal.trim() })}
                              aria-label="Save memory"
                              className="rounded-lg bg-emerald-600/80 p-1 text-white hover:bg-emerald-500"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMemId(null)}
                              aria-label="Cancel edit"
                              className="rounded-lg bg-white/10 p-1 text-violet-200 hover:bg-white/20"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <p className="mt-0.5 text-white">{m.value}</p>
                        )}
                      </div>
                      {editingMemId !== m.id && (
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemId(m.id);
                              setEditMemVal(m.value);
                            }}
                            aria-label={`Edit memory ${m.label}`}
                            className="rounded-lg p-1 text-violet-300/60 hover:bg-white/10 hover:text-sky-300"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMemoryMutation.mutate(m.id)}
                            aria-label={`Delete memory ${m.label}`}
                            className="rounded-lg p-1 text-violet-300/60 hover:bg-white/10 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!memLabel.trim() || !memValue.trim()) return;
                    addMemoryMutation.mutate();
                  }}
                  className="mt-3 space-y-2 border-t border-white/10 pt-3"
                >
                  <input
                    placeholder="Label (e.g. Spice level)"
                    value={memLabel}
                    onChange={(e) => setMemLabel(e.target.value)}
                    className="h-9 w-full rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white placeholder:text-violet-300/50 focus:border-violet-400 focus:outline-none"
                  />
                  <div className="flex gap-1.5">
                    <input
                      placeholder="Value (e.g. Less oily)"
                      value={memValue}
                      onChange={(e) => setMemValue(e.target.value)}
                      className="h-9 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 text-xs text-white placeholder:text-violet-300/50 focus:border-violet-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Add memory"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-500"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <select
                    value={memCategory}
                    onChange={(e) => setMemCategory(e.target.value as AiMemoryItem['category'])}
                    className="h-8 w-full rounded-xl border border-white/15 bg-black/30 px-2.5 text-[11px] text-violet-200"
                  >
                    <option value="PREFERENCE">Preference</option>
                    <option value="TIMING">Meal Timing</option>
                    <option value="DIET">Diet</option>
                    <option value="KITCHEN">Kitchen</option>
                    <option value="NOTIFICATION">Notification</option>
                  </select>
                </form>
              </div>

              <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-5 backdrop-blur-xl">
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <Bell className="h-4 w-4 text-sky-400" />
                  Notifications
                </p>
                <div className="mt-3 space-y-2 text-[11px]">
                  {data.notifications.length ? (
                    data.notifications.slice(0, 4).map((n) => (
                      <div key={n.id} className="rounded-xl bg-black/25 p-3">
                        <p className="font-semibold text-white">{n.title}</p>
                        <p className="mt-0.5 text-violet-200/80">{n.body}</p>
                      </div>
                    ))
                  ) : (
                    <p className="text-violet-300/60">No notifications yet.</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => clearHistoryMutation.mutate()}
                className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-violet-200 hover:bg-white/10"
              >
                Start Fresh Session
              </button>
            </>
          ) : (
            <div className="rounded-3xl border border-violet-300/15 bg-white/[0.05] p-5 text-xs text-violet-200/80 backdrop-blur-xl space-y-3">
              <p className="font-semibold text-white">Privacy &amp; Honesty</p>
              <p>
                Mic listening only starts on tap with your explicit browser permission. No private
                order data is ever shown before login.
              </p>
              <p className="text-[11px] text-violet-300/70">
                Using Web Speech API for free browser STT/TTS. Connect LiveKit Agents + Azure/ElevenLabs +
                a Mixamo/ARKit{' '}
                <code className="rounded bg-white/10 px-1 py-0.5 font-mono text-[10px]">.glb</code>{' '}
                avatar for cinema-grade neural phoneme lip-sync.
              </p>
            </div>
          )}
        </aside>
      </main>

      {/* Bottom Floating Voice Control Bar */}
      <footer className="relative z-20 border-t border-violet-300/15 bg-[#0a0417]/80 px-4 py-3 backdrop-blur-xl sm:px-6">
        {!authLoading && !user ? (
          <div className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-3">
            <p className="text-xs text-violet-200">
              Sign in to talk to your personal BANGYA AI companion (Customer or Kitchen Partner).
            </p>
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-5 text-sm font-bold text-white shadow-lg hover:opacity-95"
            >
              Sign In to Launch AI
            </Link>
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-2.5">
            {/* Quick Voice Command Chips */}
            <div className="flex flex-wrap justify-center gap-1.5">
              {quickPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMutation.mutate({ text: prompt, channel: 'VOICE' })}
                  className="rounded-full border border-violet-300/20 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-violet-100 hover:border-sky-400/50 hover:bg-violet-500/20 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileSheet(mobileSheet === 'CONTEXT' ? 'NONE' : 'CONTEXT')}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-violet-300/20 bg-white/5 text-violet-200 lg:hidden"
                aria-label="Open schedule and orders"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => void handleStartListening()}
                className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-lg transition-all ${
                  avatarState === 'LISTENING'
                    ? 'bg-sky-400 text-slate-950 ring-4 ring-sky-400/35'
                    : 'bg-gradient-to-tr from-violet-600 via-purple-500 to-sky-500 text-white hover:scale-105'
                }`}
                aria-label={avatarState === 'LISTENING' ? 'Stop listening' : 'Start voice command'}
                title={micConsent ? 'Speak in Hindi or English' : 'Tap to grant microphone consent and speak'}
              >
                {avatarState === 'LISTENING' ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </button>

              {avatarState === 'SPEAKING' && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 text-xs font-semibold text-rose-100"
                >
                  <Square className="h-3.5 w-3.5 fill-current" /> Stop
                </button>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!inputText.trim() || sendMutation.isPending) return;
                  const txt = inputText.trim();
                  setInputText('');
                  stopSpeaking();
                  sendMutation.mutate({ text: txt, channel: 'TEXT' });
                }}
                className="flex flex-1 gap-2"
              >
                <input
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    isPartner
                      ? 'Speak or type… e.g. "Brijesh ka khana ready hai"'
                      : 'Speak or type… e.g. "Mera khana ready hua kya?"'
                  }
                  className="h-12 flex-1 rounded-2xl border border-violet-300/20 bg-white/[0.06] px-4 text-sm text-white placeholder:text-violet-300/50 focus:border-sky-400/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendMutation.isPending || !inputText.trim()}
                  className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-violet-600 text-white transition-colors hover:bg-violet-500 disabled:opacity-40"
                  aria-label="Send message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>

              <button
                type="button"
                onClick={() => setMobileSheet(mobileSheet === 'MEMORY' ? 'NONE' : 'MEMORY')}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-violet-300/20 bg-white/5 text-violet-200 lg:hidden"
                aria-label="Open personal memory"
              >
                <Brain className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </footer>

      {/* Mobile Compact Bottom Sheet */}
      {mobileSheet !== 'NONE' && user && data && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/60 backdrop-blur-sm lg:hidden">
          <div className="max-h-[70vh] w-full overflow-y-auto rounded-t-3xl border-t border-violet-300/20 bg-[#120826] p-5 text-violet-50">
            <div className="mb-4 flex items-center justify-between">
              <p className="font-display text-lg font-bold">
                {mobileSheet === 'CONTEXT' ? 'Orders & Schedule' : 'Personal Memory & Alerts'}
              </p>
              <button
                type="button"
                onClick={() => setMobileSheet('NONE')}
                className="rounded-lg bg-white/10 p-1.5"
                aria-label="Close sheet"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mobileSheet === 'CONTEXT' ? (
              <div className="space-y-2.5 text-xs">
                {(isPartner ? data.roleData.todayOrders : data.roleData.upcomingOrders)?.map((o) => (
                  <div key={o.id} className="rounded-2xl border border-white/10 bg-black/30 p-3">
                    <p className="font-semibold text-white">{o.itemTitle}</p>
                    <p className="text-violet-300">{o.prepStatus} · {o.pickupWindow}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                {data.memories.map((m) => (
                  <div key={m.id} className="rounded-2xl border border-white/10 bg-black/30 p-3">
                    <p className="text-sky-300">{m.label}</p>
                    <p className="text-white">{m.value}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
