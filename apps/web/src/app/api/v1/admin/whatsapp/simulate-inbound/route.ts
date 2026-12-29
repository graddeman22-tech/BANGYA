import { z } from 'zod';
import { requireAdmin } from '@/server/auth';
import { processInboundWhatsAppMessage } from '@/server/whatsapp/service';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const simulateSchema = z.object({
  waId: z.string().trim().min(10).max(20),
  profileName: z.string().trim().max(80).optional(),
  messageType: z.enum(['TEXT', 'LOCATION']).default('TEXT'),
  text: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

/**
 * Admin-only test harness to exercise real DB-backed WhatsApp AI flows before Meta approval is finalized.
 */
export async function POST(request: Request) {
  return guard(async () => {
    await requireAdmin();
    const body = await parseJsonBody(request, simulateSchema);
    const result = await processInboundWhatsAppMessage({ ...body, isSimulated: true });
    return ok(result);
  });
}
