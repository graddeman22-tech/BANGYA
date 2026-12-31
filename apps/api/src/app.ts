import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { prisma } from './config/prisma.js';
import { openApiSpec } from './config/swagger.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { publicKitchensRouter } from './modules/kitchens/kitchens.public.routes.js';
import { publicRouter } from './modules/public/public.routes.js';
import { whatsappRouter } from './modules/whatsapp/whatsapp.routes.js';
import { whatsappAdminRouter } from './modules/whatsapp/whatsapp.admin.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { customerRouter } from './modules/customer/customer.routes.js';
import { partnerRouter } from './modules/partner/partner.routes.js';
import { adminRouter } from './modules/admin/admin.routes.js';
import { chefRouter } from './modules/chef/chef.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  const allowedOrigins = env.WEB_ORIGIN.split(',').map((s) => s.trim());
  const corsOptions: cors.CorsOptions = {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
  app.use(cors(corsOptions));
  app.options('*', cors(corsOptions));
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    })
  );

  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  app.get('/api/v1/health', async (_req, res) => {
    try {
      const [{ postgis_version }] = await prisma.$queryRaw<Array<{ postgis_version: string }>>`
        SELECT PostGIS_Lib_Version() AS postgis_version
      `;
      res.json({
        success: true,
        data: {
          status: 'healthy',
          service: 'bangya-api',
          database: 'connected',
          postgis: postgis_version,
          timestamp: new Date().toISOString(),
        },
      });
    } catch {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database connection check failed' },
      });
    }
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/kitchens', publicKitchensRouter);
  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/whatsapp', whatsappRouter);
  app.use('/api/v1/admin/whatsapp', whatsappAdminRouter);
  app.use('/api/v1/ai', aiRouter);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/customer', customerRouter);
  app.use('/api/v1/partner', partnerRouter);
  app.use('/api/v1/chef', chefRouter);
  app.use('/api/v1/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
