import { env } from '../config/env.js';

export type DetectedLanguage = 'EN' | 'HI' | 'HINGLISH';

export interface AiGroundingContext {
  language: DetectedLanguage;
  userMessage: string;
  isLinkedUser: boolean;
  userName?: string | null;
  companyName: string;
  siteUrl: string;
  supportPhone: string;
  officeAddress: string;
  supportHours: string;
  nearbyKitchensSummary: string;
  menuAndPriceSummary: string;
  subscriptionInfoSummary: string;
  orderSummary: string;
  matchedFaqAnswer?: string | null;
  intent: string;
}

export interface AiGenerationResult {
  reply: string;
  providerUsed: string;
  latencyMs: number;
}

const HINDI_DEVANAGARI = /[\u0900-\u097F]/;
const HINGLISH_KEYWORDS = /\b(namaste|khana|tiffin|mujhe|mera|meri|mere|kahan|paas|kitna|kitne|paisa|daam|price kya|order kahan|madad|shikayat|band|roko|chahiye|batao|kaise|kya|hai|hain|kripya|dhanyavaad|ruko)\b/i;

export function detectLanguage(text: string): DetectedLanguage {
  if (HINDI_DEVANAGARI.test(text)) return 'HI';
  if (HINGLISH_KEYWORDS.test(text)) return 'HINGLISH';
  return 'EN';
}

function buildSystemPrompt(ctx: AiGroundingContext): string {
  return [
    `You are the official 24/7 WhatsApp assistant for ${ctx.companyName} ("Ghar Jaisa Khana, Har Roz").`,
    `Language to reply in: ${ctx.language === 'HI' ? 'Hindi (Devanagari)' : ctx.language === 'HINGLISH' ? 'Friendly Hinglish (Latin script)' : 'Clear, warm English'}.`,
    `STRICT RULES:`,
    `1. ONLY use facts provided in the GROUNDED FACTS block below.`,
    `2. NEVER invent prices, menus, kitchen names, ratings, delivery status, refunds, or personal details.`,
    `3. ${ctx.companyName} is strictly SELF-PICKUP within 1 KM (NO delivery riders, NO delivery fees). Pickup uses single-use OTP/QR.`,
    `4. NEVER expose personal data if the user is not linked (isLinkedUser=${ctx.isLinkedUser}).`,
    `5. Never claim a live human agent is online right now; support team hours are ${ctx.supportHours}.`,
    `6. Keep replies concise, friendly, and WhatsApp-readable (plain text, short paragraphs/bullets).`,
    ``,
    `GROUNDED FACTS:`,
    `- Office: ${ctx.officeAddress} | Support Phone: ${ctx.supportPhone} | Website: ${ctx.siteUrl}`,
    `- Nearby Kitchens (PostGIS 1 KM): ${ctx.nearbyKitchensSummary || 'None queried yet'}`,
    `- Menus & Pricing: ${ctx.menuAndPriceSummary || 'Ask user to share location pin or visit website'}`,
    `- Subscriptions: ${ctx.subscriptionInfoSummary}`,
    `- Linked User Orders: ${ctx.orderSummary}`,
    ctx.matchedFaqAnswer ? `- FAQ Match: ${ctx.matchedFaqAnswer}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

async function callGemini(ctx: AiGroundingContext): Promise<string | null> {
  if (!env.GEMINI_API_KEY) return null;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemPrompt(ctx) }] },
      contents: [{ role: 'user', parts: [{ text: ctx.userMessage }] }],
      generationConfig: { temperature: 0.25, maxOutputTokens: 350 },
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
}

async function callOpenAI(ctx: AiGroundingContext): Promise<string | null> {
  if (!env.OPENAI_API_KEY) return null;
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      temperature: 0.25,
      max_tokens: 350,
      messages: [
        { role: 'system', content: buildSystemPrompt(ctx) },
        { role: 'user', content: ctx.userMessage },
      ],
    }),
  });
  if (!res.ok) return null;
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return json.choices?.[0]?.message?.content?.trim() ?? null;
}

/**
 * Generates a strictly fact-grounded WhatsApp reply using the configured AI provider,
 * falling back cleanly to the deterministic grounded response when external keys are absent.
 */
export async function generateGroundedAiReply(
  preferredProvider: string,
  ctx: AiGroundingContext,
  deterministicReply: string
): Promise<AiGenerationResult> {
  const started = Date.now();
  const provider = (preferredProvider || env.AI_PROVIDER).toLowerCase();

  try {
    if (provider === 'gemini' && env.GEMINI_API_KEY) {
      const text = await callGemini(ctx);
      if (text) {
        return { reply: text, providerUsed: `gemini:${env.GEMINI_MODEL}`, latencyMs: Date.now() - started };
      }
    }
    if (provider === 'openai' && env.OPENAI_API_KEY) {
      const text = await callOpenAI(ctx);
      if (text) {
        return { reply: text, providerUsed: `openai:${env.OPENAI_MODEL}`, latencyMs: Date.now() - started };
      }
    }
  } catch {
    // Graceful fallback to deterministic grounded reply so customer never hits dead air
  }

  return {
    reply: deterministicReply,
    providerUsed: 'grounded-db-engine',
    latencyMs: Date.now() - started,
  };
}
