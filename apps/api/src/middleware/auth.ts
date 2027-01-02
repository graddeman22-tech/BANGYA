import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { Errors } from '../utils/errors.js';

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  email: string;
  fullName: string;
  type: 'access';
}

export function signAccessToken(user: AuthUser): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    fullName: user.fullName,
    type: 'access',
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
  });
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(Errors.unauthorized('Missing or malformed authorization token'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.type !== 'access' || !decoded.sub) {
      return next(Errors.unauthorized('Invalid access token'));
    }
    req.user = {
      id: decoded.sub,
      role: decoded.role,
      email: decoded.email,
      fullName: decoded.fullName,
    };
    return next();
  } catch {
    return next(Errors.unauthorized('Access token expired or invalid'));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(Errors.unauthorized());
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(Errors.forbidden(`Requires role: ${allowedRoles.join(' or ')}`));
    }
    return next();
  };
}

/**
 * Verifies the requesting partner owns the given kitchen (Admins bypass).
 */
export async function assertKitchenOwnership(kitchenId: string, user: AuthUser) {
  if (user.role === 'ADMIN' || user.role === 'SUPER_ADMIN') return;
  const kitchen = await prisma.kitchen.findUnique({
    where: { id: kitchenId },
    select: { partnerProfile: { select: { userId: true } } },
  });
  if (!kitchen) throw Errors.notFound('Kitchen not found');
  if (kitchen.partnerProfile.userId !== user.id) {
    throw Errors.forbidden('You can only access your own kitchen records');
  }
}
