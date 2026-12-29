import 'dotenv/config';
import { z } from 'zod';

const boolSchema = (defaultVal = false) =>
  z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .default(defaultVal);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  PUBLIC_WEB_URL: z.string().default('http://localhost:3000'),
  COOKIE_SECURE: boolSchema(false),
  DATABASE_URL: z.string().min(10, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(7),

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

  // OTP Provider
  OTP_PROVIDER: z.enum(['console', 'msg91', 'twilio']).default('console'),
  OTP_TTL_MINUTES: z.coerce.number().int().positive().default(10),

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

  // Payments (Razorpay)
  RAZORPAY_MODE: z.enum(['test', 'live']).default('test'),
  RAZORPAY_KEY_ID: z.string().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(''),

  // Storage
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  UPLOAD_DIR: z.string().default('./uploads'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
