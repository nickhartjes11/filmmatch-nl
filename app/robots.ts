import type { MetadataRoute } from 'next';

const SITE_URL = 'https://www.filmmatch.nl';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // API-routes en de inlog-callback hoeven niet in zoekmachines.
      disallow: ['/api/', '/auth/'],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
