// Leeg antwoord: proxy.ts zet bij dit verzoek de logincookies opnieuw vanaf de server,
// zodat de browser ze niet na 7 dagen weggooit (Safari). Zie proxy.ts.
export function GET() {
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
