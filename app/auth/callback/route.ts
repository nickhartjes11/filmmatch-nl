import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '../../../lib/supabase/server';

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code');
  // Alleen vaste, interne bestemmingen toestaan (voorkomt open redirects).
  const next = request.nextUrl.searchParams.get('next');
  const allowedNext = next === '/wachtwoord-herstellen' ? next : null;
  const supabase = await createSupabaseServerClient();

  if (!supabase) {
    return NextResponse.redirect(new URL('/?auth=not-configured', request.url));
  }

  if (!code) {
    if (allowedNext) return NextResponse.redirect(new URL(`${allowedNext}?status=verlopen`, request.url));
    return NextResponse.redirect(new URL('/?auth=confirmation-failed', request.url));
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (allowedNext) {
    const resetDestination = error ? `${allowedNext}?status=verlopen` : allowedNext;
    return NextResponse.redirect(new URL(resetDestination, request.url));
  }
  const destination = error ? '/?auth=confirmation-failed' : '/?auth=confirmed';
  return NextResponse.redirect(new URL(destination, request.url));
}