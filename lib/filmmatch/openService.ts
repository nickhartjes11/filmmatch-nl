// Een streamingdienst openen vanuit FilmMatch. Staat de app op je telefoon, dan neemt die het adres meestal over.

import { safeServiceUrl } from './streamingLinks.ts';

interface ServiceAddress {
  home: string;
  // Alleen bij diensten met een vast adres om op een titel te zoeken.
  search?: (title: string) => string;
  // Alleen bij diensten waarvan we het nummer van een film kennen: direct naar de film (zie serviceIds.ts en videolandLinks.ts).
  film?: (id: string) => string;
}

const SERVICES: Record<string, ServiceAddress> = {
  Netflix: { home: 'https://www.netflix.com/browse', search: (title) => `https://www.netflix.com/search?q=${encodeURIComponent(title)}`, film: (id) => `https://www.netflix.com/title/${encodeURIComponent(id)}` },
  'Prime Video': { home: 'https://www.primevideo.com/', search: (title) => `https://www.primevideo.com/search?phrase=${encodeURIComponent(title)}` },
  'Disney+': { home: 'https://www.disneyplus.com/', film: (id) => `https://www.disneyplus.com/browse/${encodeURIComponent(id)}` },
  // De app opent wel bij /movies, maar niet bij de voorpagina. /home en /search doen het zonder app niet.
  'HBO Max': { home: 'https://play.hbomax.com/movies' },
  // De app luistert alleen naar v2.videoland.com, niet naar www. (zie videolandLinks.ts).
  Videoland: { home: 'https://v2.videoland.com/', film: (id) => `https://v2.videoland.com/${encodeURIComponent(id)}` },
};

export interface ServiceLink {
  url: string;
  // Opent de dienst zonder te zoeken: dan moet je de titel daar zelf invullen.
  needsTitle: boolean;
  // Gaat direct naar de pagina van de film.
  direct: boolean;
}

// null bij een dienst die we niet kennen.
export function serviceLink(name: string, title?: string, filmId?: string): ServiceLink | null {
  const service = Object.hasOwn(SERVICES, name) ? SERVICES[name] : null;
  if (!service) return null;
  // Een complete link in plaats van een nummer.
  if (filmId?.startsWith('https:')) {
    const url = safeServiceUrl(name, filmId);
    if (url) return { url, needsTitle: false, direct: true };
  } else if (filmId && service.film) return { url: service.film(filmId), needsTitle: false, direct: true };
  const query = title?.trim();
  if (query && service.search) return { url: service.search(query), needsTitle: false, direct: false };
  return { url: service.home, needsTitle: Boolean(query), direct: false };
}
