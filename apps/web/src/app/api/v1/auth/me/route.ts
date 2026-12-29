import { getSupabaseUser, resolveAppUser, toAuthUserPayload } from '@/server/auth';
import { AppError, Errors } from '@/server/errors';
import { guard, ok } from '@/server/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  return guard(async () => {
    const supabaseUser = await getSupabaseUser();
    if (!supabaseUser) throw Errors.unauthorized('Please sign in to continue');

    const user = await resolveAppUser(supabaseUser);
    if (!user) {
      throw new AppError(
        404,
        'ACCOUNT_NOT_FOUND',
        'No BANGYA account is linked to this email yet. Please create an account.'
      );
    }
    if (user.status !== 'ACTIVE') {
      throw Errors.forbidden('This account is not active. Please contact support.');
    }

    return ok({ user: toAuthUserPayload(user) });
  });
}
