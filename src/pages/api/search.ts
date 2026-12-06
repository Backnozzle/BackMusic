import type { APIRoute } from 'astro';
import { searchCatalog } from '../../modules/catalog/itunes.service';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const q = url.searchParams.get('q') || '';
  if (q.trim().length < 2) {
    return new Response(JSON.stringify({ albums: [], artists: [] }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const results = await searchCatalog(q);
  return new Response(JSON.stringify(results), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
    },
  });
};
