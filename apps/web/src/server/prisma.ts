import { PrismaClient } from '@prisma/client';
import { resolveRuntimeDatabaseUrl } from '@/server/env';

// Prisma's schema reads DATABASE_URL; Vercel's Supabase integration exposes the
// pooled Prisma URL under POSTGRES_PRISMA_URL instead, so bridge it here.
if (!process.env.DATABASE_URL) {
  process.env.DATABASE_URL = resolveRuntimeDatabaseUrl();
}

const globalForPrisma = globalThis as unknown as { bangyaPrisma?: PrismaClient };

export const prisma =
  globalForPrisma.bangyaPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'production' ? ['error'] : ['error', 'warn'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.bangyaPrisma = prisma;
}
