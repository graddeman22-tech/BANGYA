import { NextResponse } from 'next/server';
import { prisma } from '@/server/prisma';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [{ postgis_version }] = await prisma.$queryRaw<Array<{ postgis_version: string }>>`
      SELECT PostGIS_Lib_Version() AS postgis_version
    `;
    return NextResponse.json({
      success: true,
      data: {
        status: 'healthy',
        service: 'bangya-web',
        database: 'connected',
        postgis: postgis_version,
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Database connection check failed' },
      },
      { status: 503 }
    );
  }
}
