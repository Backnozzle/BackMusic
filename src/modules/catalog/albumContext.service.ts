export interface RelatedAlbumItem {
  itunesId: string;
  title: string;
  artistName: string;
  coverUrl: string;
  releaseYear: number | null;
  trackCount: number;
}

export interface AlbumEditorialContext {
  summary: string | null;
  sourceName: 'Wikipedia' | null;
  sourceUrl: string | null;
  relatedAlbums: RelatedAlbumItem[];
}

// Caché en memoria del servidor para evitar repetir llamadas a Wikipedia/iTunes
const editorialCache = new Map<string, { data: AlbumEditorialContext; expiresAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas

async function tryWikipediaCandidate(
  lang: 'es' | 'en',
  query: string,
  artistFirstWord: string
): Promise<{ summary: string; sourceUrl: string | null } | null> {
  try {
    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=1&format=json`;

    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(1200) });
    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();
    const firstHit = searchData?.query?.search?.[0];
    if (!firstHit?.title) return null;

    const snippetText = `${firstHit.title} ${firstHit.snippet || ''}`.toLowerCase();
    const isMusicContext =
      snippetText.includes('álbum') ||
      snippetText.includes('album') ||
      snippetText.includes('disco') ||
      snippetText.includes('canción') ||
      snippetText.includes('ep');

    if (!snippetText.includes(artistFirstWord) && !isMusicContext) return null;

    const summaryRes = await fetch(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(firstHit.title)}`,
      { signal: AbortSignal.timeout(1200) }
    );
    if (!summaryRes.ok) return null;

    const summaryData = await summaryRes.json();
    if (summaryData?.type === 'standard' && summaryData?.extract) {
      const sentences = summaryData.extract
        .split(/(?<=\.)\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .join(' ');

      if (sentences.length > 40) {
        return {
          summary: sentences,
          sourceUrl: summaryData.content_urls?.desktop?.page || null,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function fetchWikipediaSummary(
  title: string,
  artistName: string
): Promise<{ summary: string; sourceUrl: string | null } | null> {
  const cleanTitle = title
    .replace(/\s*\([^)]*(deluxe|remaster|edition|version|anniversary|expanded)[^)]*\)/gi, '')
    .replace(/\s*-\s*(EP|Single)$/i, '')
    .trim();

  const artistFirstWord = artistName.toLowerCase().split(' ')[0];

  // Ejecuta español e inglés en paralelo (tarda máximo 1.2s en vez de 6s)
  const [esResult, enResult] = await Promise.all([
    tryWikipediaCandidate('es', `${cleanTitle} álbum ${artistName}`, artistFirstWord),
    tryWikipediaCandidate('en', `${cleanTitle} album ${artistName}`, artistFirstWord),
  ]);

  return esResult ?? enResult;
}

async function fetchRelatedAlbums(
  currentItunesId: string,
  artistItunesId: string | null | undefined,
  artistName: string,
  genre: string | null | undefined
): Promise<RelatedAlbumItem[]> {
  const seen = new Set<string>([String(currentItunesId)]);
  const collected: RelatedAlbumItem[] = [];

  try {
    if (artistItunesId) {
      const res = await fetch(
        `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistItunesId)}&entity=album&limit=8`,
        { signal: AbortSignal.timeout(1500) }
      );
      if (res.ok) {
        const data = await res.json();
        for (const item of data.results || []) {
          if (item.wrapperType !== 'collection') continue;
          const id = String(item.collectionId);
          if (seen.has(id)) continue;
          seen.add(id);

          collected.push({
            itunesId: id,
            title: item.collectionName,
            artistName: item.artistName,
            coverUrl: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
            releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : null,
            trackCount: item.trackCount || 0,
          });
        }
      }
    }

    if (collected.length < 6) {
      const term = genre && genre !== 'Música' ? `${artistName} ${genre}` : artistName;
      const res = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=8`,
        { signal: AbortSignal.timeout(1500) }
      );
      if (res.ok) {
        const data = await res.json();
        for (const item of data.results || []) {
          const id = String(item.collectionId);
          if (seen.has(id)) continue;
          seen.add(id);

          collected.push({
            itunesId: id,
            title: item.collectionName,
            artistName: item.artistName,
            coverUrl: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
            releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : null,
            trackCount: item.trackCount || 0,
          });
        }
      }
    }
  } catch {
    // Silencioso
  }

  return collected.slice(0, 6);
}

export async function getAlbumEditorialContext(params: {
  itunesId: string;
  title: string;
  artistName: string;
  artistItunesId?: string | null;
  genre?: string | null;
}): Promise<AlbumEditorialContext> {
  const cacheKey = String(params.itunesId);
  const cached = editorialCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const [wiki, relatedAlbums] = await Promise.all([
    fetchWikipediaSummary(params.title, params.artistName),
    fetchRelatedAlbums(
      params.itunesId,
      params.artistItunesId,
      params.artistName,
      params.genre
    ),
  ]);

  const result: AlbumEditorialContext = {
    summary: wiki?.summary ?? null,
    sourceName: wiki ? 'Wikipedia' : null,
    sourceUrl: wiki?.sourceUrl ?? null,
    relatedAlbums,
  };

  editorialCache.set(cacheKey, {
    data: result,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return result;
}
