import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import { env } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { timingSafeEqualHex } from '../../utils/crypto.js';
import { Errors } from '../../utils/errors.js';

export const paymentsRouter = Router();

/**
 * Public non-secret payment gateway readiness descriptor for the checkout UI.
 * Never exposes Razorpay secret keys.
 */
paymentsRouter.get(
  '/config',
  asyncHandler(async (_req, res) => {
    const razorpayConfigured = Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);
    res.json({
      success: true,
      data: {
        gateway: 'razorpay',
        mode: env.RAZORPAY_MODE,
        liveReady: env.RAZORPAY_MODE === 'live' && razorpayConfigured,
        keyId: env.RAZORPAY_KEY_ID ? env.RAZORPAY_KEY_ID : null,
        checkoutMode: razorpayConfigured ? 'razorpay' : 'test_simulated',
        note: razorpayConfigured
          ? 'Razorpay gateway keys configured.'
          : 'Razorpay API keys are not configured. Checkout runs in clearly labeled TEST_MODE without charging any real card.',
      },
    });
  })
);

/**
 * Server-side Razorpay webhook with HMAC-SHA256 verification and idempotency.
 */
paymentsRouter.post(
  '/razorpay/webhook',
  asyncHandler(async (req: Request & { rawBody?: Buffer }, res) => {
    const secret = env.RAZORPAY_WEBHOOK_SECRET;
    if (!secret) {
      throw Errors.badRequest(
        'RAZORPAY_WEBHOOK_SECRET is not configured. Live webhooks are disabled until credentials are set.'
      );
    }

    const signature = String(req.headers['x-razorpay-signature'] ?? '');
    if (!signature || !req.rawBody) {
      throw Errors.unauthorized('Missing webhook signature or raw payload');
    }

    const expected = crypto.createHmac('sha256', secret).update(req.rawBody).digest('hex');
    if (!timingSafeEqualHex(signature, expected)) {
      throw Errors.unauthorized('Invalid Razorpay webhook signature');
    }

    const eventId = String(req.headers['x-razorpay-event-id'] ?? '') || crypto.randomUUID();
    const payload = req.body as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
    };
    const eventType = payload.event ?? 'unknown';

    // Idempotency check
    const existing = await prisma.webhookEvent.findUnique({ where: { eventId } });
    if (existing) {
      res.json({ success: true, duplicate: true });
      return;
    }

    const paymentEntity = payload.payload?.payment?.entity;
    const gatewayOrderId = paymentEntity?.order_id;
    const gatewayPaymentId = paymentEntity?.id;

    let linkedPaymentId: string | null = null;

    if (gatewayOrderId) {
      const payment = await prisma.payment.findUnique({
        where: { gatewayOrderId },
        include: { subscription: true, chefBooking: true },
      });

      if (payment) {
        linkedPaymentId = payment.id;
        if (eventType === 'payment.captured') {
          await prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: 'CAPTURED',
                gatewayPaymentId: gatewayPaymentId ?? payment.gatewayPaymentId,
                verifiedAt: new Date(),
              },
            });
            if (payment.subscription && payment.subscription.status === 'PENDING_PAYMENT') {
              await tx.subscription.update({
                where: { id: payment.subscription.id },
                data: { status: 'ACTIVE' },
              });
            }
            if (payment.chefBooking && payment.chefBooking.status === 'PENDING_PAYMENT') {
              await tx.chefBooking.update({
                where: { id: payment.chefBooking.id },
                data: { status: 'CONFIRMED' },
              });
            }
          });
        } else if (eventType === 'payment.failed') {
          await prisma.payment.update({
            where: { id: payment.id },
            data: { status: 'FAILED', failureReason: 'Gateway reported payment failure' },
          });
        }
      }
    }

    await prisma.webhookEvent.create({
      data: {
        eventId,
        source: 'razorpay',
        eventType,
        signature,
        paymentId: linkedPaymentId,
        payloadJson: req.body as object,
      },
    });

    res.json({ success: true, received: true });
  })
);
