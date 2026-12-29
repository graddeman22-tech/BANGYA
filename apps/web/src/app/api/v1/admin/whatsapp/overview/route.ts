import { prisma } from '@/server/prisma';
import { env } from '@/server/env';
import { getPublicBusinessConfig } from '@/server/business';
import { requireAdmin } from '@/server/auth';
import { isWhatsAppCloudConfigured } from '@/server/whatsapp/provider';
import { getOrCreateBotConfig } from '@/server/whatsapp/service';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  return guard(async () => {
    await requireAdmin();
    const config = await getOrCreateBotConfig();
    const business = getPublicBusinessConfig();
    const [
      totalConversations,
      automatedResponses,
      pendingHandovers,
      failedDeliveries,
      inboundCount,
      faqCount,
      contactSubmissionsOpen,
    ] = await Promise.all([
      prisma.whatsAppConversation.count(),
      prisma.whatsAppMessage.count({ where: { direction: 'OUTBOUND', aiGenerated: true } }),
      prisma.whatsAppConversation.count({ where: { mode: 'HUMAN_HANDOVER' } }),
      prisma.whatsAppMessage.count({ where: { deliveryStatus: 'FAILED' } }),
      prisma.whatsAppMessage.count({ where: { direction: 'INBOUND' } }),
      prisma.whatsAppFaq.count({ where: { isActive: true } }),
      prisma.contactSubmission.count({ where: { status: 'OPEN' } }),
    ]);

    return ok({
      connectionStatus: isWhatsAppCloudConfigured() ? 'CONNECTED' : 'NOT_CONFIGURED',
      apiVersion: env.WHATSAPP_API_VERSION,
      botEnabled: config.botEnabled,
      aiEnabled: config.aiEnabled,
      aiProvider: config.aiProvider,
      externalKeysPresent: {
        whatsappAccessToken: Boolean(env.WHATSAPP_ACCESS_TOKEN),
        whatsappPhoneNumberId: Boolean(env.WHATSAPP_PHONE_NUMBER_ID),
        whatsappAppSecret: Boolean(env.WHATSAPP_APP_SECRET),
        geminiApiKey: Boolean(env.GEMINI_API_KEY),
        openaiApiKey: Boolean(env.OPENAI_API_KEY),
      },
      businessNumberCheckNote: business.whatsapp.businessNumberCheckNote,
      metrics: {
        totalConversations,
        automatedResponses,
        pendingHandovers,
        failedDeliveries,
        inboundCount,
        faqCount,
        contactSubmissionsOpen,
      },
    });
  });
}
