'use client';

import { useEffect, useState } from 'react';
import { serviceLink } from '../lib/filmmatch/openService';
import Icon from './Icon';
import StreamingLogo from './StreamingLogo';
import type { Provider } from './types';

// De streaminglogo's bij een geopende film. Tik erop en de dienst gaat open, waar het kan meteen bij deze film.
// Zet dit in een rij met flex-wrap: de melding krijgt een eigen regel.
export default function FilmServiceLinks({ title, providers }: { title: string; providers: readonly Provider[] }) {
  const [copiedFor, setCopiedFor] = useState<string | null>(null);

  // De melding blijft staan tot je terug bent in FilmMatch, en verdwijnt daarna vanzelf.
  useEffect(() => {
    if (!copiedFor) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      clearTimeout(timer);
      if (document.visibilityState === 'visible') timer = setTimeout(() => setCopiedFor(null), 8_000);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', start); };
  }, [copiedFor]);

  const copyTitle = async (service: string) => {
    try {
      await navigator.clipboard.writeText(title);
      setCopiedFor(service);
    } catch {
      // Kopiëren mag niet in deze browser: de dienst gaat gewoon open.
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        {providers.map((provider) => {
          const link = serviceLink(provider.provider_name, title);
          const logo = <StreamingLogo name={provider.provider_name} logoPath={provider.logo_path} className="h-7 w-7 rounded-lg" />;
          if (!link) return <span key={provider.provider_id} className="flex">{logo}</span>;
          const label = link.needsTitle ? `${provider.provider_name} openen en de titel kopiëren` : `${title} zoeken op ${provider.provider_name}`;
          return (
            <a
              key={provider.provider_id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              title={label}
              onClick={() => { if (link.needsTitle) void copyTitle(provider.provider_name); else setCopiedFor(null); }}
              className="flex h-10 items-center gap-1 rounded-xl bg-white/10 pl-1.5 pr-2 text-sky-100 transition hover:bg-white/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-300"
            >
              {logo}
              <Icon name="external" className="h-3.5 w-3.5" />
            </a>
          );
        })}
      </div>
      {copiedFor && <p role="status" className="basis-full text-[0.8125rem] text-sky-100">Titel gekopieerd. Plak hem in het zoekveld van {copiedFor}.</p>}
    </>
  );
}
