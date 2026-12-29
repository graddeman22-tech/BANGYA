import type { User } from '@prisma/client';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { prisma } from '@/server/prisma';
import { Errors } from '@/server/errors';

export interface AuthUserPayload {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: User['role'];
  status: User['status'];
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl: string | null;
}

export function toAuthUserPayload(user: User): AuthUserPayload {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    status: user.status,
    emailVerified: user.emailVerified,
    phoneVerified: user.phoneVerified,
    avatarUrl: user.avatarUrl,
  };
}

export async function getSupabaseUser(): Promise<SupabaseUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
}

/**
 * Maps a verified Supabase Auth identity to its BANGYA application user.
 * First sign-in links an existing account row (matched by verified email) to
 * the Supabase user id; unknown emails return null until registration finishes.
 */
export async function resolveAppUser(supabaseUser: SupabaseUser): Promise<User | null> {
  const linked = await prisma.user.findUnique({ where: { supabaseUserId: supabaseUser.id } });
  if (linked) return linked;

  const email = supabaseUser.email?.toLowerCase();
  if (!email || !supabaseUser.email_confirmed_at) return null;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (!existing || existing.supabaseUserId) return null;

  return prisma.user.update({
    where: { id: existing.id },
    data: {
      supabaseUserId: supabaseUser.id,
      emailVerified: true,
      lastLoginAt: new Date(),
    },
  });
}

export async function getAppUser(): Promise<User | null> {
  const supabaseUser = await getSupabaseUser();
  if (!supabaseUser) return null;
  return resolveAppUser(supabaseUser);
}

export async function requireAppUser(): Promise<User> {
  const user = await getAppUser();
  if (!user) throw Errors.unauthorized('Please sign in to continue');
  if (user.status !== 'ACTIVE') {
    throw Errors.forbidden('This account is not active. Please contact support.');
  }
  return user;
}

export async function requireAdmin(): Promise<User> {
  const user = await requireAppUser();
  if (user.role !== 'ADMIN') throw Errors.forbidden('Requires role: ADMIN');
  return user;
}
