import Link from 'next/link';

interface SiteFooterProps {
  className?: string;
}

export default function SiteFooter({ className = '' }: SiteFooterProps) {
  const year = new Date().getFullYear();

  return (
    <footer className={`relative z-10 w-full px-4 py-6 text-center text-xs leading-relaxed text-sky-100/80 ${className}`}>
      <nav aria-label="Voettekst" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>© {year} FilmMatch.nl</span>
        <Link href="/privacy" className="underline underline-offset-4 transition hover:text-white">
          Privacyverklaring
        </Link>
      </nav>
      <p className="mx-auto mt-2 max-w-md text-[11px] text-sky-100/65">
        Filmgegevens en afbeeldingen via TMDB. Dit product gebruikt de TMDB API, maar is niet goedgekeurd of gecertificeerd door TMDB.
      </p>
    </footer>
  );
}