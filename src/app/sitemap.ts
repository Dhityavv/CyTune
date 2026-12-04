import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://cytune.app';
  const now = new Date();

  const routes = [
    '',
    '/search',
    '/library',
    '/games',
    '/games/guess-the-song',
    '/games/trivia',
    '/find-my-song',
    '/insights',
    '/store',
    '/info',
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: now,
    changeFrequency: route === '' ? 'daily' : 'weekly',
    priority: route === '' ? 1 : 0.7,
  }));
}
