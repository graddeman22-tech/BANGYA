import { z } from 'zod';
import { phoneRegex } from '@bangya/shared';
import { prisma } from '@/server/prisma';
import { getSupabaseUser, resolveAppUser, toAuthUserPayload } from '@/server/auth';
import { Errors } from '@/server/errors';
import { guard, ok, parseJsonBody } from '@/server/http';

export const dynamic = 'force-dynamic';

const completeRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name').max(120),
  phone: z.string().trim().regex(phoneRegex, 'Enter a valid phone number (e.g. +919876543210)'),
  role: z.enum(['CUSTOMER', 'PARTNER']).default('CUSTOMER'),
});

/**
 * Finishes self-service registration after the email OTP has been verified by
 * Supabase Auth. Only the verified session email is trusted; role can never be
 * escalated to ADMIN from the client.
 */
export async function POST(request: Request) {
  return guard(async () => {
    const body = await parseJsonBody(request, completeRegistrationSchema);
    const supabaseUser = await getSupabaseUser();
    if (!supabaseUser || !supabaseUser.email || !supabaseUser.email_confirmed_at) {
      throw Errors.unauthorized('Verify your email before creating an account');
    }

    const existing = await resolveAppUser(supabaseUser);
    if (existing) {
      if (existing.status !== 'ACTIVE') {
        throw Errors.forbidden('This account is not active. Please contact support.');
      }
      return ok({ user: toAuthUserPayload(existing), linkedExisting: true });
    }

    const phoneTaken = await prisma.user.findUnique({ where: { phone: body.phone } });
    if (phoneTaken) {
      throw Errors.conflict('This phone number is already linked to another account');
    }

    const created = await prisma.user.create({
      data: {
        supabaseUserId: supabaseUser.id,
        fullName: body.fullName,
        email: supabaseUser.email.toLowerCase(),
        phone: body.phone,
        role: body.role,
        emailVerified: true,
        phoneVerified: false,
        lastLoginAt: new Date(),
      },
    });

    return ok({ user: toAuthUserPayload(created), linkedExisting: false }, 201);
  });
}
