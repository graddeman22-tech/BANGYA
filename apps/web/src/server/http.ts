import { NextResponse, type NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';
import type { ZodTypeAny, z } from 'zod';
import { AppError, Errors } from '@/server/errors';

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function errorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return NextResponse.json(
        {
          success: false,
          error: { code: 'CONFLICT', message: 'A record with this unique value already exists' },
        },
        { status: 409 }
      );
    }
    if (err.code === 'P2025') {
      return NextResponse.json(
        {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Requested record was not found' },
        },
        { status: 404 }
      );
    }
  }

  console.error('[v0] BANGYA API error:', err);
  return NextResponse.json(
    {
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred. Please try again.' },
    },
    { status: 500 }
  );
}

/**
 * Wraps a route handler so thrown AppError / Prisma errors become the standard
 * `{ success: false, error }` JSON envelope.
 */
export async function guard(handler: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await handler();
  } catch (err) {
    return errorResponse(err);
  }
}

export async function parseJsonBody<T extends ZodTypeAny>(
  request: Request,
  schema: T
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw Errors.badRequest('Invalid JSON body');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw Errors.badRequest('Validation failed', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

export function parseQuery<T extends ZodTypeAny>(request: NextRequest, schema: T): z.infer<T> {
  const raw = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw Errors.badRequest('Invalid query parameters', parsed.error.flatten().fieldErrors);
  }
  return parsed.data;
}

export function clientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0]?.trim() || null;
  return request.headers.get('x-real-ip');
}
