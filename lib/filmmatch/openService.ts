// Een streamingdienst openen vanuit FilmMatch. Staat de app op je telefoon, dan neemt die het adres meestal over.

interface ServiceAddress {
  home: string;
  // Alleen bij diensten met een vast adres om op een titel te zoeken.
  search?: (title: string) => string;
}

const SERVICES: Record<string, ServiceAddress> = {
  Netflix: { home: 'https://www.netflix.com/browse', search: (title) => `https://www.netflix.com/search?q=${encodeURIComponent(title)}` },
  'Prime Video': { home: 'https://www.primevideo.com/', search: (title) => `https://www.primevideo.com/search?phrase=${encodeURIComponent(title)}` },
  'Disney+': { home: 'https://www.disneyplus.com/' },
  'HBO Max': { home: 'https://play.hbomax.com/' },
  Videoland: { home: 'https://www.videoland.com/' },
};

export interface ServiceLink {
  url: string;
  // Opent de dienst zonder te zoeken: dan moet je de titel daar zelf invullen.
  needsTitle: boolean;
}

// null bij een dienst die we niet kennen.
export function serviceLink(name: string, title?: string): ServiceLink | null {
  const service = Object.hasOwn(SERVICES, name) ? SERVICES[name] : null;
  if (!service) return null;
  const query = title?.trim();
  if (query && service.search) return { url: service.search(query), needsTitle: false };
  return { url: service.home, needsTitle: Boolean(query) };
}
