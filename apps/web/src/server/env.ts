import { z } from 'zod';

const boolSchema = (defaultVal = false) =>
  z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .default(defaultVal);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PUBLIC_WEB_URL: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(10, 'DATABASE_URL is required'),

  // Centralised Business & Contact Info
  BUSINESS_COMPANY_NAME: z.string().default('BANGYA'),
  BUSINESS_TAGLINE: z.string().default('Ghar Jaisa Khana, Har Roz'),
  BUSINESS_FOUNDER_NAME: z.string().default('Brijesh Bhardwaj'),
  BUSINESS_FOUNDER_DESIGNATION: z.string().default('Founder & CEO'),
  BUSINESS_CONTACT_PHONE: z.string().default('8953148406'),
  BUSINESS_CONTACT_COUNTRY_CODE: z.string().default('+91'),
  BUSINESS_SUPPORT_EMAIL: z.string().default('support@bangya.in'),
  BUSINESS_OFFICE_LINE1: z.string().default('New Ashok Nagar'),
  BUSINESS_OFFICE_CITY: z.string().default('New Delhi'),
  BUSINESS_OFFICE_PINCODE: z.string().default('110096'),
  BUSINESS_OFFICE_COUNTRY: z.string().default('India'),
  BUSINESS_SUPPORT_HOURS: z.string().default('08:00 AM - 09:00 PM IST'),

  // Meta WhatsApp Business Platform / Cloud API (SERVER-SIDE ONLY)
  WHATSAPP_API_VERSION: z.string().default('v21.0'),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(''),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional().default(''),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(''),
  WHATSAPP_VERIFY_TOKEN: z.string().optional().default(''),
  WHATSAPP_APP_SECRET: z.string().optional().default(''),
  WHATSAPP_BUSINESS_NUMBER: z.string().default('918953148406'),

  // Configurable AI Assistant Provider (SERVER-SIDE ONLY)
  AI_PROVIDER: z.enum(['grounded', 'gemini', 'openai']).default('grounded'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-2.0-flash'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

function resolveDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    ''
  );
}

export function resolveRuntimeDatabaseUrl(): string {
  return resolveDatabaseUrl();
}

function loadEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse({
    ...process.env,
    DATABASE_URL: resolveDatabaseUrl(),
  });
  if (!parsed.success) {
    console.error('[v0] Invalid environment configuration:', parsed.error.flatten().fieldErrors);
    throw new Error('Server environment is not configured correctly');
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

/**
 * Lazy, build-safe env accessor. Values are parsed on first runtime access so
 * `next build` never fails when secrets are only present at runtime.
 */
export const env: ServerEnv = new Proxy({} as ServerEnv, {
  get(_target, prop: string) {
    return loadEnv()[prop as keyof ServerEnv];
  },
});

export { boolSchema };
