import { Router, type Request } from 'express';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { getPublicBusinessConfig } from '../../config/business.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/auth.js';
import { Errors } from '../../utils/errors.js';
import {
  isWhatsAppCloudConfigured,
  verifyMetaWebhookSignature,
} from '../../providers/whatsapp.js';
import {
  getOrCreateBotConfig,
  processInboundWhatsAppMessage,
} from './whatsapp.service.js';

export const whatsappRouter = Router();

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

/**
 * Public status used by the Floating WhatsApp button (never exposes tokens/secrets).
 */
whatsappRouter.get(
  '/public-status',
  asyncHandler(async (_req, res) => {
    const config = await getOrCreateBotConfig();
    const business = getPublicBusinessConfig();
    res.json({
      success: true,
      data: {
        cloudApiConfigured: isWhatsAppCloudConfigured(),
        botEnabled: config.botEnabled,
        aiEnabled: config.aiEnabled,
        clickToChatUrl: business.whatsapp.clickToChatUrl,
        supportHours: business.contact.supportHours,
        welcomePreview: config.welcomeMessageEn.split('\n')[0],
      },
    });
  })
);

/**
 * Official Meta WhatsApp Cloud API Webhook Verification (GET).
 */
whatsappRouter.get('/webhook', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && env.WHATSAPP_VERIFY_TOKEN && token === env.WHATSAPP_VERIFY_TOKEN) {
    res.status(200).send(String(challenge ?? ''));
    return;
  }
  res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Invalid webhook verify token' } });
});

/**
 * Official Meta WhatsApp Cloud API Inbound Webhook (POST).
 * Verified using HMAC-SHA256 X-Hub-Signature-256 against the raw request body.
 */
whatsappRouter.post(
  '/webhook',
  asyncHandler(async (req: RawBodyRequest, res) => {
    const sig = req.headers['x-hub-signature-256'] as string | undefined;
    if (!verifyMetaWebhookSignature(req.rawBody, sig)) {
      res.status(401).json({
        success: false,
        error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature verification failed' },
      });
      return;
    }

    const body = req.body as {
      entry?: Array<{
        changes?: Array<{
          value?: {
            contacts?: Array<{ wa_id?: string; profile?: { name?: string } }>;
            messages?: Array<{
              id?: string;
              from?: string;
              type?: string;
              text?: { body?: string };
              location?: { latitude?: number; longitude?: number };
            }>;
            statuses?: Array<{
              id?: string;
              status?: string;
              errors?: Array<{ code?: number; title?: string }>;
            }>;
          };
        }>;
      }>;
    };

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) continue;

        // Track outbound message delivery/read/failed statuses from Meta
        for (const st of value.statuses ?? []) {
          if (!st.id) continue;
          const mapped =
            st.status === 'read'
              ? 'READ'
              : st.status === 'delivered'
                ? 'DELIVERED'
                : st.status === 'failed'
                  ? 'FAILED'
                  : 'SENT';
          await prisma.whatsAppMessage.updateMany({
            where: { waMessageId: st.id },
            data: {
              deliveryStatus: mapped,
              errorCode: st.errors?.[0]?.code ? String(st.errors[0].code) : null,
              errorMessage: st.errors?.[0]?.title ?? null,
            },
          });
        }

        const profileMap = new Map<string, string>();
        for (const c of value.contacts ?? []) {
          if (c.wa_id && c.profile?.name) profileMap.set(c.wa_id, c.profile.name);
        }

        for (const msg of value.messages ?? []) {
          if (!msg.from) continue;
          if (msg.type === 'text' && msg.text?.body) {
            await processInboundWhatsAppMessage({
              waId: msg.from,
              profileName: profileMap.get(msg.from),
              waMessageId: msg.id,
              messageType: 'TEXT',
              text: msg.text.body,
            });
          } else if (msg.type === 'location' && msg.location?.latitude != null && msg.location?.longitude != null) {
            await processInboundWhatsAppMessage({
              waId: msg.from,
              profileName: profileMap.get(msg.from),
              waMessageId: msg.id,
              messageType: 'LOCATION',
              lat: msg.location.latitude,
              lng: msg.location.longitude,
            });
          }
        }
      }
    }

    res.status(200).json({ status: 'EVENT_RECEIVED' });
  })
);

/**
 * Allows an authenticated BANGYA customer to explicitly link their WhatsApp number.
 */
whatsappRouter.post(
  '/link-account',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw Errors.notFound('User not found');
    const waId = user.phone.replace(/\D/g, '');
    const normalized = waId.length === 10 ? `91${waId}` : waId;

    const conv = await prisma.whatsAppConversation.upsert({
      where: { waId: normalized },
      update: { userId: user.id, profileName: user.fullName, optedIn: true },
      create: { waId: normalized, userId: user.id, profileName: user.fullName, optedIn: true },
    });

    res.json({
      success: true,
      data: { conversationId: conv.id, linkedPhone: user.phone, optedIn: conv.optedIn },
    });
  })
);
