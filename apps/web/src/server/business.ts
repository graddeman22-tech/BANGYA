import { env } from '@/server/env';

export function getPublicBusinessConfig() {
  const digitsOnlyPhone = env.BUSINESS_CONTACT_PHONE.replace(/\D/g, '');
  const waDigits = env.WHATSAPP_BUSINESS_NUMBER.replace(/\D/g, '') || `91${digitsOnlyPhone}`;
  const defaultWelcome =
    'Namaste! I would like to know about BANGYA home-style food subscriptions near me.';
  const whatsappCloudConfigured = Boolean(
    env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_VERIFY_TOKEN
  );

  return {
    companyName: env.BUSINESS_COMPANY_NAME,
    tagline: env.BUSINESS_TAGLINE,
    founder: {
      name: env.BUSINESS_FOUNDER_NAME,
      designation: env.BUSINESS_FOUNDER_DESIGNATION,
      photoUrl: '/images/founder-brijesh.jpg',
    },
    contact: {
      phoneDisplay: digitsOnlyPhone,
      phoneE164: `${env.BUSINESS_CONTACT_COUNTRY_CODE}${digitsOnlyPhone}`,
      telUrl: `tel:${env.BUSINESS_CONTACT_COUNTRY_CODE}${digitsOnlyPhone}`,
      email: env.BUSINESS_SUPPORT_EMAIL,
      supportHours: env.BUSINESS_SUPPORT_HOURS,
    },
    office: {
      line1: env.BUSINESS_OFFICE_LINE1,
      city: env.BUSINESS_OFFICE_CITY,
      pincode: env.BUSINESS_OFFICE_PINCODE,
      country: env.BUSINESS_OFFICE_COUNTRY,
      formatted: `${env.BUSINESS_OFFICE_LINE1}, ${env.BUSINESS_OFFICE_CITY} – ${env.BUSINESS_OFFICE_PINCODE}, ${env.BUSINESS_OFFICE_COUNTRY}`,
    },
    whatsapp: {
      clickToChatUrl: `https://wa.me/${waDigits}?text=${encodeURIComponent(defaultWelcome)}`,
      cloudApiConfigured: whatsappCloudConfigured,
      aiProvider: env.AI_PROVIDER,
      businessNumberCheckNote:
        'Before registering this number on Meta WhatsApp Cloud API, confirm whether it is already active on personal WhatsApp or the WhatsApp Business app (migration or a separate dedicated business number may be required).',
    },
  };
}
