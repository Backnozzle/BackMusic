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

const editorialCache = new Map<string, { data: AlbumEditorialContext; expiresAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 horas

function normalizeText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMatchingAlbumPageTitle(pageTitle: string, cleanAlbumTitle: string, artistName: string): boolean {
  const normPage = normalizeText(pageTitle);
  const normAlbum = normalizeText(cleanAlbumTitle);
  const normArtist = normalizeText(artistName);

  // Nunca aceptar la página del artista/banda o discografía
  if (
    normPage === normArtist ||
    normPage.includes('band') ||
    normPage.includes('banda') ||
    normPage.includes('discography') ||
    normPage.includes('discografia') ||
    normPage.includes('musician') ||
    normPage.includes('singer')
  ) {
    return false;
  }

  // El título de la página debe contener el título del álbum
  return (
    normPage.includes(normAlbum) ||
    (normAlbum.length >= 6 && normAlbum.includes(normPage) && normPage.length >= 4)
  );
}

async function tryWikipediaCandidate(
  lang: 'es' | 'en',
  cleanTitle: string,
  artistName: string
): Promise<{ summary: string; sourceUrl: string | null } | null> {
  try {
    const query =
      lang === 'es'
        ? `intitle:"${cleanTitle}" ${artistName}`
        : `intitle:"${cleanTitle}" ${artistName}`;

    const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=3&format=json`;

    const searchRes = await fetch(searchUrl, { signal: AbortSignal.timeout(1400) });
    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();
    const hits: { title: string; snippet?: string }[] = searchData?.query?.search || [];
    if (hits.length === 0) return null;

    const matchingHit = hits.find((hit) =>
      isMatchingAlbumPageTitle(hit.title, cleanTitle, artistName)
    );
    if (!matchingHit) return null;

    const summaryRes = await fetch(
      `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
        matchingHit.title
      )}`,
      { signal: AbortSignal.timeout(1400) }
    );
    if (!summaryRes.ok) return null;

    const summaryData = await summaryRes.json();
    if (summaryData?.type !== 'standard' || !summaryData?.extract) return null;

    // Verificar también el título final tras redirecciones de Wikipedia
    if (
      summaryData.title &&
      !isMatchingAlbumPageTitle(summaryData.title, cleanTitle, artistName)
    ) {
      return null;
    }

    const lowerExtract = summaryData.extract.toLowerCase();
    const isAlbumArticle =
      lowerExtract.includes('álbum') ||
      lowerExtract.includes('album') ||
      lowerExtract.includes('ep ') ||
      lowerExtract.includes('disco') ||
      lowerExtract.includes('mixtape') ||
      lowerExtract.includes('soundtrack') ||
      lowerExtract.includes('banda sonora');

    const normArtist = normalizeText(artistName);
    const artistTokens = normArtist.split(' ').filter((w) => w.length > 2);
    const mentionsArtist =
      artistTokens.length === 0 ||
      artistTokens.some((token) => normalizeText(summaryData.extract).includes(token));

    if (!isAlbumArticle || !mentionsArtist) return null;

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

  if (!cleanTitle) return null;

  const [esResult, enResult] = await Promise.all([
    tryWikipediaCandidate('es', cleanTitle, artistName),
    tryWikipediaCandidate('en', cleanTitle, artistName),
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
  const cacheKey = `v2:${params.itunesId}`;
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
