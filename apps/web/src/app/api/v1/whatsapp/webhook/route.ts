import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/server/prisma';
import { env } from '@/server/env';
import {
  isWhatsAppCloudConfigured,
  verifyMetaWebhookSignature,
} from '@/server/whatsapp/provider';
import { processInboundWhatsAppMessage } from '@/server/whatsapp/service';
import { guard } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get('hub.mode');
  const token = request.nextUrl.searchParams.get('hub.verify_token');
  const challenge = request.nextUrl.searchParams.get('hub.challenge');

  if (
    mode === 'subscribe' &&
    env.WHATSAPP_VERIFY_TOKEN &&
    token === env.WHATSAPP_VERIFY_TOKEN
  ) {
    return new NextResponse(challenge ?? '', { status: 200 });
  }
  return NextResponse.json(
    { success: false, error: { code: 'FORBIDDEN', message: 'Invalid webhook verify token' } },
    { status: 403 }
  );
}

/**
 * Official Meta WhatsApp Cloud API Inbound Webhook (POST).
 * Verified using HMAC-SHA256 X-Hub-Signature-256 against the raw request body.
 */
export async function POST(request: Request) {
  return guard(async () => {
    const rawBody = Buffer.from(await request.arrayBuffer());
    const signature = request.headers.get('x-hub-signature-256') ?? undefined;

    if (!verifyMetaWebhookSignature(rawBody, signature)) {
      return NextResponse.json(
        {
          success: false,
          error: { code: 'INVALID_SIGNATURE', message: 'Webhook signature verification failed' },
        },
        { status: 401 }
      );
    }

    let body: {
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
    try {
      body = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return NextResponse.json(
        { success: false, error: { code: 'BAD_REQUEST', message: 'Invalid JSON webhook payload' } },
        { status: 400 }
      );
    }

    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        const value = change.value;
        if (!value) continue;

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
          } else if (
            msg.type === 'location' &&
            msg.location?.latitude != null &&
            msg.location?.longitude != null
          ) {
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

    return NextResponse.json({ status: 'EVENT_RECEIVED' });
  });
}
