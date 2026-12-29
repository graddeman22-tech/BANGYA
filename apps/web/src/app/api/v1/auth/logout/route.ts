import { createClient } from '@/lib/supabase/server';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function POST() {
  return guard(async () => {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return ok({ loggedOut: true });
  });
}
