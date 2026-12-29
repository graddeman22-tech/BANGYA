import { z } from 'zod';
import { ROLES, PLAN_TYPES, DIET_TYPES, SLOT_TYPES } from './constants.js';

export const phoneRegex = /^\+?[1-9]\d{9,14}$/;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name').max(120),
  email: z.string().trim().toLowerCase().email('Enter a valid email address'),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number (e.g. +919876543210)'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include a letter')
    .regex(/\d/, 'Password must include a number'),
  role: z.enum(['CUSTOMER', 'PARTNER']).default('CUSTOMER'),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or phone number'),
  password: z.string().min(1, 'Password is required'),
});

export const requestOtpSchema = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number'),
  purpose: z.enum(['VERIFY_PHONE', 'LOGIN']).default('VERIFY_PHONE'),
});

export const verifyOtpSchema = z.object({
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number'),
  otp: z.string().trim().length(6, 'OTP must be 6 digits').regex(/^\d{6}$/, 'OTP must be numeric'),
  purpose: z.enum(['VERIFY_PHONE', 'LOGIN']).default('VERIFY_PHONE'),
});

export const coordinatesSchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

export const kitchenDiscoveryQuerySchema = coordinatesSchema.extend({
  dietType: z.enum(DIET_TYPES).optional(),
  slotType: z.enum(SLOT_TYPES).optional(),
  search: z.string().trim().max(100).optional(),
  sundaySpecialOnly: z.coerce.boolean().optional(),
});

export const createAddressSchema = z.object({
  label: z.string().trim().min(1).max(60),
  addressLine: z.string().trim().min(5).max(300),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode'),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().optional(),
});

export const subscriptionQuoteSchema = z.object({
  kitchenId: z.string().uuid(),
  slotId: z.string().uuid(),
  planType: z.enum(PLAN_TYPES),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  customerLat: z.number().min(-90).max(90),
  customerLng: z.number().min(-180).max(180),
});

export const roleSchema = z.enum(ROLES);
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RequestOtpInput = z.infer<typeof requestOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type KitchenDiscoveryQuery = z.infer<typeof kitchenDiscoveryQuerySchema>;
export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type SubscriptionQuoteInput = z.infer<typeof subscriptionQuoteSchema>;
