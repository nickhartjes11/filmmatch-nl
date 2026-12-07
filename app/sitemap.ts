import type { MetadataRoute } from 'next';

const SITE_URL = 'https://www.filmmatch.nl';

// Alleen openbare pagina's die in Google mogen verschijnen.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: SITE_URL,
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/hoe-werkt-het`,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/privacy`,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];
}
