import { prisma } from '../../config/prisma.js';
import { env } from '../../config/env.js';
import { Errors } from '../../utils/errors.js';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashPassword,
  sha256,
  timingSafeEqualHex,
  verifyPassword,
} from '../../utils/crypto.js';
import { recordAuditLog } from '../../utils/audit.js';
import { signAccessToken } from '../../middleware/auth.js';
import { getOtpProvider } from '../../providers/otp.js';
import type { RegisterInput, LoginInput, RequestOtpInput, VerifyOtpInput } from '@bangya/shared';
import type { UserRole } from '@prisma/client';

const REFRESH_COOKIE_NAME = 'bangya_refresh';
export { REFRESH_COOKIE_NAME };

function sanitizeUser(user: {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  avatarUrl: string | null;
  createdAt: Date;
}) {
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
    createdAt: user.createdAt,
  };
}

async function issueSessionTokens(
  user: { id: string; email: string; role: UserRole; fullName: string },
  meta: { userAgent?: string; ipAddress?: string }
) {
  const accessToken = signAccessToken(user);
  const rawRefresh = generateOpaqueToken(48);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(rawRefresh),
      expiresAt,
      userAgent: meta.userAgent?.slice(0, 250) ?? null,
      ipAddress: meta.ipAddress ?? null,
    },
  });

  return { accessToken, rawRefresh, expiresAt };
}

export async function registerUser(
  input: RegisterInput,
  meta: { userAgent?: string; ipAddress?: string }
) {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { phone: input.phone }] },
    select: { email: true, phone: true },
  });
  if (existing) {
    throw Errors.conflict(
      existing.email === input.email
        ? 'An account with this email already exists'
        : 'An account with this phone number already exists'
    );
  }

  const passwordHash = await hashPassword(input.password);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: input.role,
        status: 'ACTIVE',
      },
    });

    if (input.role === 'CUSTOMER') {
      await tx.customerProfile.create({ data: { userId: created.id } });
    } else if (input.role === 'PARTNER') {
      await tx.partnerProfile.create({ data: { userId: created.id, kycStatus: 'NOT_SUBMITTED' } });
    }

    await recordAuditLog(
      {
        actorId: created.id,
        actorRole: created.role,
        action: 'USER_REGISTERED',
        entityType: 'User',
        entityId: created.id,
        meta: { role: created.role },
        ipAddress: meta.ipAddress,
      },
      tx
    );

    return created;
  });

  const tokens = await issueSessionTokens(user, meta);
  return { user: sanitizeUser(user), ...tokens };
}

export async function loginUser(
  input: LoginInput,
  meta: { userAgent?: string; ipAddress?: string }
) {
  const identifier = input.identifier.trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: identifier }, { phone: input.identifier.trim() }] },
  });
  if (!user) {
    throw Errors.unauthorized('Invalid credentials');
  }
  if (user.status === 'SUSPENDED') {
    throw Errors.forbidden('Your account has been suspended. Please contact BANGYA support.');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw Errors.unauthorized('Invalid credentials');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const tokens = await issueSessionTokens(user, meta);
  return { user: sanitizeUser(user), ...tokens };
}

export async function rotateRefreshToken(
  rawRefresh: string | undefined,
  meta: { userAgent?: string; ipAddress?: string }
) {
  if (!rawRefresh) {
    throw Errors.unauthorized('Refresh token missing');
  }

  const tokenHash = sha256(rawRefresh);
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!existing || existing.revokedAt || existing.expiresAt < new Date()) {
    throw Errors.unauthorized('Session expired. Please log in again.');
  }
  if (existing.user.status === 'SUSPENDED') {
    throw Errors.forbidden('Account is suspended');
  }

  // Rotate: revoke old refresh token immediately and issue a new pair
  await prisma.refreshToken.update({
    where: { id: existing.id },
    data: { revokedAt: new Date() },
  });

  const tokens = await issueSessionTokens(existing.user, meta);
  return { user: sanitizeUser(existing.user), ...tokens };
}

export async function revokeRefreshToken(rawRefresh: string | undefined) {
  if (!rawRefresh) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: sha256(rawRefresh), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPhoneOtp(input: RequestOtpInput) {
  const code = generateNumericOtp(6);
  const expiresAt = new Date(Date.now() + env.OTP_TTL_MINUTES * 60 * 1000);

  await prisma.otpCode.updateMany({
    where: { phone: input.phone, purpose: input.purpose, consumedAt: null },
    data: { consumedAt: new Date() },
  });

  await prisma.otpCode.create({
    data: {
      phone: input.phone,
      purpose: input.purpose,
      codeHash: sha256(`${input.phone}:${input.purpose}:${code}`),
      expiresAt,
    },
  });

  const provider = getOtpProvider();
  await provider.sendOtp(input.phone, code, input.purpose);

  return {
    message: 'OTP sent successfully',
    expiresInSeconds: env.OTP_TTL_MINUTES * 60,
  };
}

export async function verifyPhoneOtp(
  input: VerifyOtpInput,
  meta: { userAgent?: string; ipAddress?: string }
) {
  const record = await prisma.otpCode.findFirst({
    where: {
      phone: input.phone,
      purpose: input.purpose,
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!record) {
    throw Errors.badRequest('OTP expired or not requested');
  }
  if (record.attempts >= 5) {
    await prisma.otpCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });
    throw Errors.tooManyRequests('Too many invalid OTP attempts. Please request a new code.');
  }

  const expected = sha256(`${input.phone}:${input.purpose}:${input.otp}`);
  if (!timingSafeEqualHex(expected, record.codeHash)) {
    await prisma.otpCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
    throw Errors.badRequest('Invalid OTP code');
  }

  await prisma.otpCode.update({ where: { id: record.id }, data: { consumedAt: new Date() } });

  const user = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (!user) {
    return { verified: true, user: null };
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { phoneVerified: true, lastLoginAt: new Date() },
  });

  if (input.purpose === 'LOGIN') {
    if (updated.status === 'SUSPENDED') throw Errors.forbidden('Account is suspended');
    const tokens = await issueSessionTokens(updated, meta);
    return { verified: true, user: sanitizeUser(updated), ...tokens };
  }

  return { verified: true, user: sanitizeUser(updated) };
}

export async function getCurrentUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      customerProfile: { include: { addresses: { orderBy: { isDefault: 'desc' } } } },
      partnerProfile: {
        select: {
          id: true,
          kycStatus: true,
          bankVerified: true,
          bankAccountMasked: true,
          fssaiNumber: true,
          kitchens: { select: { id: true, name: true, slug: true, status: true, locality: true } },
        },
      },
    },
  });
  if (!user) throw Errors.notFound('User not found');

  return {
    ...sanitizeUser(user),
    customerProfile: user.customerProfile,
    partnerProfile: user.partnerProfile,
  };
}
