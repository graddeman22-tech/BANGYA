import { getPublicBusinessConfig } from '@/server/business';
import { isWhatsAppCloudConfigured } from '@/server/whatsapp/provider';
import { getOrCreateBotConfig } from '@/server/whatsapp/service';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

/**
 * Public status used by the Floating WhatsApp button (never exposes tokens/secrets).
 */
export async function GET() {
  return guard(async () => {
    const config = await getOrCreateBotConfig();
    const business = getPublicBusinessConfig();
    return ok({
      cloudApiConfigured: isWhatsAppCloudConfigured(),
      botEnabled: config.botEnabled,
      aiEnabled: config.aiEnabled,
      clickToChatUrl: business.whatsapp.clickToChatUrl,
      supportHours: business.contact.supportHours,
      welcomePreview: config.welcomeMessageEn.split('\n')[0],
    });
  });
}
