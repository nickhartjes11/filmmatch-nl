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
        <Link href="/hoe-werkt-het" className="underline underline-offset-4 transition hover:text-white">
          Hoe werkt het?
        </Link>
        <Link href="/privacy" className="underline underline-offset-4 transition hover:text-white">
          Privacyverklaring
        </Link>
      </nav>
      <div className="mx-auto mt-2 max-w-lg space-y-1 text-[11px] text-sky-100/65">
        <p>
          Filmgegevens en afbeeldingen via{' '}
          <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">TMDB</a>.
          Dit product gebruikt de TMDB API, maar is niet goedgekeurd of gecertificeerd door TMDB.
        </p>
        <p>
          Streaminggegevens (waar je een film kunt kijken) via{' '}
          <a href="https://www.justwatch.com/nl" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">JustWatch</a>.
          Directe links naar films mede via de{' '}
          <a href="https://www.movieofthenight.com/about/api" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">Streaming Availability API by Movie of the Night</a>.
        </p>
        <p>
          IMDb-cijfers: informatie met dank aan{' '}
          <a href="https://www.imdb.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">IMDb</a>{' '}
          (imdb.com), voor niet-commercieel gebruik, en de{' '}
          <a href="https://www.omdbapi.com" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">OMDb API</a>.
        </p>
      </div>
    </footer>
  );
}
 