import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Handles the redirect from a Supabase email link (magic link / OTP template)
 * and exchanges the authorization code for a cookie-backed session.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const redirectTo = searchParams.get('next') ?? '/login';

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${redirectTo.startsWith('/') ? redirectTo : '/login'}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?verified=0`);
}
