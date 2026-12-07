import type { APIRoute } from 'astro';
import { getAlbumEditorialContext } from '../../modules/catalog/albumContext.service';

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const itunesId = url.searchParams.get('itunesId') || '';
  const title = url.searchParams.get('title') || '';
  const artistName = url.searchParams.get('artistName') || '';
  const artistItunesId = url.searchParams.get('artistItunesId');
  const genre = url.searchParams.get('genre');

  if (!itunesId || !title || !artistName) {
    return new Response(
      JSON.stringify({ summary: null, sourceName: null, sourceUrl: null, relatedAlbums: [] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const context = await getAlbumEditorialContext({
    itunesId,
    title,
    artistName,
    artistItunesId,
    genre,
  });

  return new Response(JSON.stringify(context), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
