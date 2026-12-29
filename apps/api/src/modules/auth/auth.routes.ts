import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import {
  loginSchema,
  registerSchema,
  requestOtpSchema,
  verifyOtpSchema,
} from '@bangya/shared';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { requireAuth } from '../../middleware/auth.js';
import { env } from '../../config/env.js';
import {
  REFRESH_COOKIE_NAME,
  getCurrentUserProfile,
  loginUser,
  registerUser,
  requestPhoneOtp,
  revokeRefreshToken,
  rotateRefreshToken,
  verifyPhoneOtp,
} from './auth.service.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many auth attempts.' } },
});

function setRefreshCookie(res: Response, rawToken: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/v1/auth',
    expires: expiresAt,
  });
}

function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/v1/auth' });
}

authRouter.post(
  '/register',
  authLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const result = await registerUser(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setRefreshCookie(res, result.rawRefresh, result.expiresAt);
    res.status(201).json({
      success: true,
      data: { user: result.user, accessToken: result.accessToken },
    });
  })
);

authRouter.post(
  '/login',
  authLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const result = await loginUser(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setRefreshCookie(res, result.rawRefresh, result.expiresAt);
    res.json({
      success: true,
      data: { user: result.user, accessToken: result.accessToken },
    });
  })
);

authRouter.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await rotateRefreshToken(rawRefresh, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setRefreshCookie(res, result.rawRefresh, result.expiresAt);
    res.json({
      success: true,
      data: { user: result.user, accessToken: result.accessToken },
    });
  })
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await revokeRefreshToken(rawRefresh);
    clearRefreshCookie(res);
    res.json({ success: true, data: { message: 'Logged out successfully' } });
  })
);

authRouter.post(
  '/otp/request',
  authLimiter,
  validateBody(requestOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await requestPhoneOtp(req.body);
    res.json({ success: true, data: result });
  })
);

authRouter.post(
  '/otp/verify',
  authLimiter,
  validateBody(verifyOtpSchema),
  asyncHandler(async (req, res) => {
    const result = await verifyPhoneOtp(req.body, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    if ('rawRefresh' in result && result.rawRefresh && result.expiresAt) {
      setRefreshCookie(res, result.rawRefresh, result.expiresAt);
      res.json({
        success: true,
        data: { verified: true, user: result.user, accessToken: result.accessToken },
      });
      return;
    }
    res.json({ success: true, data: { verified: true, user: result.user } });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const profile = await getCurrentUserProfile(req.user!.id);
    res.json({ success: true, data: profile });
  })
);
