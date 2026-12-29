import { getPublicBusinessConfig } from '@/server/business';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  return guard(async () => ok(getPublicBusinessConfig()));
}
