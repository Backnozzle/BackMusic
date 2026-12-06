import { eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { albumsCache, type CachedTrack } from '../../core/db/schema';

export interface SearchAlbumResult {
  itunesId: string;
  title: string;
  artistId: string;
  artistName: string;
  coverUrl: string;
  releaseYear: number | null;
  genre: string;
  trackCount: number;
}

export interface SearchArtistResult {
  artistId: string;
  name: string;
  genre: string;
}

function upgradeArtworkUrl(url: string, size = 1000): string {
  if (!url) return '';
  return url.replace(/\/\d+x\d+bb\./, `/${size}x${size}bb.`);
}

export async function searchCatalog(query: string): Promise<{
  albums: SearchAlbumResult[];
  artists: SearchArtistResult[];
}> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return { albums: [], artists: [] };

  const [albumsRes, artistsRes] = await Promise.all([
    fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&entity=album&limit=12`
    ),
    fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQuery)}&entity=musicArtist&limit=6`
    ),
  ]);

  const albumsData = await albumsRes.json();
  const artistsData = await artistsRes.json();

  const albums: SearchAlbumResult[] = (albumsData.results || []).map((item: any) => ({
    itunesId: String(item.collectionId),
    title: item.collectionName,
    artistId: String(item.artistId),
    artistName: item.artistName,
    coverUrl: upgradeArtworkUrl(item.artworkUrl100, 600),
    releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : null,
    genre: item.primaryGenreName || 'Música',
    trackCount: item.trackCount || 0,
  }));

  const artists: SearchArtistResult[] = (artistsData.results || []).map((item: any) => ({
    artistId: String(item.artistId),
    name: item.artistName,
    genre: item.primaryGenreName || 'Artista',
  }));

  return { albums, artists };
}

export async function getOrCacheAlbum(itunesId: string) {
  const internalId = `itunes:${itunesId}`;

  // 1. Buscar primero en caché de Neon
  const [cached] = await db
    .select()
    .from(albumsCache)
    .where(eq(albumsCache.id, internalId))
    .limit(1);

  if (cached && cached.tracks.length > 0) {
    return cached;
  }

  // 2. Consultar detalle + tracklist en iTunes Lookup API
  const res = await fetch(
    `https://itunes.apple.com/lookup?id=${encodeURIComponent(itunesId)}&entity=song`
  );
  const data = await res.json();
  const results = data.results || [];

  const collection = results.find((r: any) => r.wrapperType === 'collection');
  if (!collection) return null;

  const tracks: CachedTrack[] = results
    .filter((r: any) => r.wrapperType === 'track' && r.kind === 'song')
    .sort((a: any, b: any) => (a.trackNumber || 0) - (b.trackNumber || 0))
    .map((t: any) => ({
      trackNumber: t.trackNumber,
      title: t.trackName,
      durationMs: t.trackTimeMillis || 0,
      previewUrl: t.previewUrl || undefined,
    }));

  const albumRecord = {
    id: internalId,
    itunesId: String(collection.collectionId),
    title: collection.collectionName,
    artistItunesId: collection.artistId ? String(collection.artistId) : '',
    artistName: collection.artistName,
    coverUrl: upgradeArtworkUrl(collection.artworkUrl100, 1000),
    releaseYear: collection.releaseDate
      ? new Date(collection.releaseDate).getFullYear()
      : null,
    genre: collection.primaryGenreName || 'Música',
    trackCount: tracks.length,
    tracks,
  };

  await db
    .insert(albumsCache)
    .values(albumRecord)
    .onConflictDoUpdate({
      target: albumsCache.id,
      set: {
        artistItunesId: albumRecord.artistItunesId,
        trackCount: albumRecord.trackCount,
        tracks: albumRecord.tracks,
        coverUrl: albumRecord.coverUrl,
        cachedAt: new Date(),
      },
    });

  return { ...albumRecord, cachedAt: new Date() };
}
