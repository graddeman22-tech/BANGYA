'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { MessageCircle, X, ExternalLink, Clock, Sparkles } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api';
import { usePublicConfig } from '@/hooks/usePublicConfig';

interface WhatsAppPublicStatus {
  cloudApiConfigured: boolean;
  botEnabled: boolean;
  aiEnabled: boolean;
  clickToChatUrl: string;
  supportHours: string;
  welcomePreview: string;
}

export function FloatingWhatsAppButton() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isHiddenRoute = pathname?.startsWith('/admin') || pathname?.startsWith('/ai');
  const { data: business } = usePublicConfig();
  const { data: status } = useQuery({
    queryKey: ['whatsapp-public-status'],
    queryFn: () => apiRequest<WhatsAppPublicStatus>('/whatsapp/public-status'),
    staleTime: 60_000,
    enabled: !isHiddenRoute,
  });

  if (isHiddenRoute) return null;

  const waUrl = status?.clickToChatUrl ?? business?.whatsapp.clickToChatUrl;
  const supportHours = status?.supportHours ?? business?.contact.supportHours ?? '08:00 AM - 09:00 PM IST';
  const welcomeText =
    status?.welcomePreview ??
    'Namaste! Welcome to BANGYA — ask about nearby 1 KM kitchens, menus, or subscriptions in English or Hindi.';

  return (
    <div className="fixed bottom-[4.5rem] right-3 z-50 flex flex-col items-end gap-3 md:bottom-4 md:right-4">
      {open && (
        <div
          role="dialog"
          aria-label="BANGYA WhatsApp Support"
          className="w-[320px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-3xl border border-line bg-surface shadow-warm-lg animate-fade-up"
        >
          <div className="flex items-start justify-between bg-[#075E54] px-5 py-4 text-white">
            <div>
              <p className="font-display text-lg font-bold leading-tight">BANGYA Support</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-emerald-100">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {status?.cloudApiConfigured && status.botEnabled
                  ? 'WhatsApp AI Assistant · 24/7'
                  : 'Click-to-chat via Official WhatsApp'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp support card"
              className="rounded-lg p-1 text-emerald-100 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="bg-[#ECE5DD]/55 p-4">
            <div className="rounded-2xl rounded-tl-sm bg-white p-3.5 text-sm leading-relaxed text-ink shadow-sm">
              <p>{welcomeText}</p>
              <p className="mt-2 text-xs text-ink-soft">
                Ask in <strong>English</strong> or <strong>हिंदी</strong> for kitchens within 1 KM,
                plans, order updates, or support.
              </p>
            </div>

            <div className="mt-3 flex items-center gap-1.5 text-[11px] text-ink-muted">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#075E54]" aria-hidden="true" />
              <span>Human team hours: {supportHours}</span>
            </div>
          </div>

          <div className="border-t border-line bg-surface p-3.5">
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-sm font-bold text-[#0b3b1e] transition-colors hover:bg-[#1ebe5a]"
              >
                <MessageCircle className="h-4 w-4 fill-current" aria-hidden="true" />
                Start WhatsApp Chat
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : (
              <p className="text-center text-xs text-ink-soft">Loading WhatsApp link…</p>
            )}
            {!status?.cloudApiConfigured && (
              <p className="mt-2 text-center text-[10px] text-ink-soft">
                Opens WhatsApp directly · Automated Cloud API connects once Meta approval is active.
              </p>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close WhatsApp support' : 'Open WhatsApp support'}
        aria-expanded={open}
        className="group flex h-11 w-11 items-center justify-center gap-2 rounded-full bg-[#25D366] text-[#0b3b1e] shadow-warm-lg transition-transform duration-200 hover:scale-[1.04] hover:bg-[#1ebe5a] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#075E54] focus-visible:ring-offset-2 sm:h-12 sm:w-auto sm:px-4"
      >
        {open ? (
          <X className="h-5 w-5" aria-hidden="true" />
        ) : (
          <MessageCircle className="h-5 w-5 fill-current" aria-hidden="true" />
        )}
        <span className="hidden text-sm font-bold sm:inline">WhatsApp</span>
      </button>
    </div>
  );
}
