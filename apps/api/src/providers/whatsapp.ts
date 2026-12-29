import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface WhatsAppSendResult {
  success: boolean;
  simulated: boolean;
  waMessageId?: string;
  statusCode?: number;
  errorCode?: string;
  errorMessage?: string;
}

export function isWhatsAppCloudConfigured(): boolean {
  return Boolean(
    env.WHATSAPP_ACCESS_TOKEN &&
      env.WHATSAPP_PHONE_NUMBER_ID &&
      env.WHATSAPP_VERIFY_TOKEN
  );
}

/**
 * Verifies Meta webhook X-Hub-Signature-256 HMAC-SHA256 against the raw request body.
 */
export function verifyMetaWebhookSignature(rawBody: Buffer | undefined, signatureHeader: string | undefined): boolean {
  if (!env.WHATSAPP_APP_SECRET) {
    // Allow unsigned only in non-production when app secret is not yet configured.
    return env.NODE_ENV !== 'production';
  }
  if (!rawBody || !signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }
  const expected =
    'sha256=' +
    crypto.createHmac('sha256', env.WHATSAPP_APP_SECRET).update(rawBody).digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Meta WhatsApp policy: free-form messages are only allowed within 24 hours of the last inbound message.
 * Outside the 24h window, only Meta-approved message templates may be used.
 */
export function isWithinCustomerCareWindow(lastInboundAt: Date | null): boolean {
  if (!lastInboundAt) return false;
  const elapsedMs = Date.now() - lastInboundAt.getTime();
  return elapsedMs <= 24 * 60 * 60 * 1000;
}

async function postMetaMessage(payload: Record<string, unknown>, maxRetries = 2): Promise<WhatsAppSendResult> {
  if (!isWhatsAppCloudConfigured()) {
    return {
      success: true,
      simulated: true,
      waMessageId: `sim_${crypto.randomUUID()}`,
      statusCode: 200,
    };
  }

  const url = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { code?: number; message?: string };
      };

      if (response.ok) {
        return {
          success: true,
          simulated: false,
          waMessageId: data.messages?.[0]?.id,
          statusCode: response.status,
        };
      }

      // Retry transient 429 / 5xx responses with exponential backoff
      if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
        continue;
      }

      return {
        success: false,
        simulated: false,
        statusCode: response.status,
        errorCode: String(data.error?.code ?? response.status),
        errorMessage: data.error?.message ?? 'Meta WhatsApp Cloud API request failed',
      };
    } catch (err) {
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400 * 2 ** attempt));
        continue;
      }
      return {
        success: false,
        simulated: false,
        errorCode: 'NETWORK_ERROR',
        errorMessage: err instanceof Error ? err.message : 'Network error calling Meta API',
      };
    }
  }

  return { success: false, simulated: false, errorCode: 'UNKNOWN', errorMessage: 'Retries exhausted' };
}

export async function sendWhatsAppText(toWaId: string, body: string): Promise<WhatsAppSendResult> {
  return postMetaMessage({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: toWaId,
    type: 'text',
    text: { preview_url: true, body },
  });
}

export async function sendWhatsAppTemplate(
  toWaId: string,
  templateName: string,
  languageCode: string,
  parameters: string[]
): Promise<WhatsAppSendResult> {
  return postMetaMessage({
    messaging_product: 'whatsapp',
    to: toWaId,
    type: 'template',
    template: {
      name: templateName,
      language: { code: languageCode },
      components:
        parameters.length > 0
          ? [
              {
                type: 'body',
                parameters: parameters.map((text) => ({ type: 'text', text })),
              },
            ]
          : [],
    },
  });
}
