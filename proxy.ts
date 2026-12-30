import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

// Supabase bewaart de login in cookies als sb-<project>-auth-token (soms opgeknipt in .0, .1, ...).
const AUTH_COOKIE = /^sb-[^-]+-auth-token(\.\d+)?$/;
const AUTH_COOKIE_MAX_AGE = 400 * 24 * 60 * 60;
// Deze route doet niets zelf: de browser roept hem aan na inloggen of een tokenverversing,
// zodat de proxy hieronder de logincookies opnieuw kan zetten.
const KEEP_SESSION_PATH = '/api/auth/session';

export async function proxy(request: NextRequest) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  let cookiesWritten = false;
  const supabase = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, cacheHeaders) {
        cookiesWritten = true;
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(cacheHeaders).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();

  // Ingelogd blijven: Safari (ook de geïnstalleerde app op iPhone) laat cookies die de browser
  // zelf via JavaScript schrijft na hooguit 7 dagen verlopen. Inloggen en tokens verversen gebeurt
  // in de browser, dus zonder dit ben je na een week zonder FilmMatch weer uitgelogd.
  // Door de cookies hier vanaf de server opnieuw te zetten, gelden de normale 400 dagen.
  const isPageVisit = request.headers.get('sec-fetch-dest') === 'document';
  const isKeepSession = request.nextUrl.pathname === KEEP_SESSION_PATH;
  if (data?.claims && !cookiesWritten && (isPageVisit || isKeepSession)) {
    const secure = request.nextUrl.protocol === 'https:';
    request.cookies.getAll()
      .filter(({ name }) => AUTH_COOKIE.test(name))
      .forEach(({ name, value }) => {
        response.cookies.set(name, value, { path: '/', sameSite: 'lax', httpOnly: false, secure, maxAge: AUTH_COOKIE_MAX_AGE });
      });
    response.headers.set('Cache-Control', 'private, no-cache, no-store, must-revalidate, max-age=0');
  }

  return response;
}

export const config = {
  matcher: [
    // api/movies en api/service-links hangen niet af van wie er is ingelogd: geen logincontrole, zodat Vercel de antwoorden kan bewaren.
    '/((?!api/movies|api/service-links|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
