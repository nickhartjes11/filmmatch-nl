import type { MetadataRoute } from 'next';
 
// Maakt van FilmMatch een installeerbare app (PWA) op telefoon en computer.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'FilmMatch.nl',
    short_name: 'FilmMatch',
    description: 'De juiste film voor vanavond, op jouw streamingdiensten.',
    lang: 'nl-NL',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#173553',
    theme_color: '#173553',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
 