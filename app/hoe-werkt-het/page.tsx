import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '../../components/SiteFooter';
import HowItWorksContent from '../../components/HowItWorks';
import OpenInApp from './OpenInApp';

export const metadata: Metadata = {
  title: 'Hoe werkt FilmMatch? | FilmMatch.nl',
  description: 'Uitleg over je matchpercentage, betere tips, je watchlist, Samen kijken, vrienden en meldingen.',
};

// Losse pagina voor bezoekers zonder account (en Google). Ingelogd? Dan opent OpenInApp de vragen binnen de app,
// met het menu en de balk onderin.
export default function HowItWorksPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#173553] text-sky-50">
      <OpenInApp />
      <header className="border-b border-white/5 bg-[#173553]/90 px-5 py-4">
        <Link href="/" aria-label="Naar FilmMatch.nl" className="inline-flex items-center gap-3 text-[19px] font-extrabold text-white">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-br from-rose-400 to-rose-600 text-[19px] shadow-[0_6px_16px_-6px_rgba(244,63,94,.8)]">🍿</span>
          <span>Film<span className="text-rose-400">Match</span>.nl</span>
        </Link>
      </header>
      <main className="mx-auto w-full max-w-[74.5rem] flex-1 px-5 py-8 sm:py-12">
        <HowItWorksContent />
        <p className="mt-8 text-sm text-sky-100/75">
          Staat je vraag er niet bij? Lees ook de <Link href="/privacy" className="underline underline-offset-4 hover:text-white">privacyverklaring</Link>.
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
