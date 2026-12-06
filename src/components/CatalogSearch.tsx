import React, { useState, useEffect, useRef } from 'react';
import { Search, Disc3, User, Music, Sparkles, Loader2, X } from 'lucide-react';
import type { SearchAlbumResult, SearchArtistResult } from '../modules/catalog/itunes.service';

interface TrackSearchResult {
  trackId: string;
  trackName: string;
  artistName: string;
  collectionId: string;
  collectionName: string;
  artworkUrl: string;
}

export default function CatalogSearch() {
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'albums' | 'artists' | 'songs'>('all');

  const [albums, setAlbums] = useState<SearchAlbumResult[]>([]);
  const [artists, setArtists] = useState<SearchArtistResult[]>([]);
  const [songs, setSongs] = useState<TrackSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        if (!query.trim()) {
          setSearchFocused(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [query]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setAlbums([]);
      setArtists([]);
      setSongs([]);
      return;
    }

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const [catalogRes, songsRes] = await Promise.all([
          fetch(`/api/search?q=${encodeURIComponent(trimmed)}`),
          fetch(
            `https://itunes.apple.com/search?term=${encodeURIComponent(
              trimmed
            )}&entity=song&limit=8`
          ),
        ]);

        const catalogData = await catalogRes.json();
        setAlbums(catalogData.albums || []);
        setArtists(catalogData.artists || []);

        if (songsRes.ok) {
          const songsData = await songsRes.json();
          const parsedSongs: TrackSearchResult[] = (songsData.results || []).map((s: any) => ({
            trackId: String(s.trackId),
            trackName: s.trackName,
            artistName: s.artistName,
            collectionId: String(s.collectionId),
            collectionName: s.collectionName,
            artworkUrl: (s.artworkUrl100 || '').replace('100x100bb', '300x300bb'),
          }));
          setSongs(parsedSongs);
        }
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query]);

  const showFilterTray = searchFocused || query.trim().length > 0;
  const hasAnyResult = albums.length > 0 || artists.length > 0 || songs.length > 0;

  return (
    <section id="buscador" className="w-full" ref={containerRef}>
      <div className="max-w-2xl mx-auto">
        {/* Barra Principal */}
        <div className="relative z-20">
          <Search className="w-5 h-5 text-[#7B6189] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchFocused(true)}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca un álbum, artista o canción..."
            className="w-full pl-12 pr-11 py-4 rounded-2xl bg-white border border-[var(--border-subtle)] text-[#20202E] placeholder:text-[var(--text-muted)] text-sm sm:text-base shadow-[0_10px_28px_-8px_rgba(32,32,46,0.08)] focus:outline-none focus:border-[#9E85AB] transition-all"
          />
          {loading ? (
            <Loader2 className="w-5 h-5 text-[#7B6189] animate-spin absolute right-4 top-1/2 -translate-y-1/2" />
          ) : (
            query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setAlbums([]);
                  setArtists([]);
                  setSongs([]);
                }}
                className="p-1 rounded-full text-[var(--text-muted)] hover:bg-[#F2EDF5] hover:text-[#20202E] absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Bandeja desplegable de filtros que emerge desde detrás */}
        <div
          className={`relative z-10 overflow-hidden transition-all duration-300 ease-out ${
            showFilterTray
              ? 'max-h-24 opacity-100 -mt-3 pt-5 pb-1'
              : 'max-h-0 opacity-0 -mt-4 pt-0 pb-0 pointer-events-none'
          }`}
        >
          <div className="bg-[#20202E] rounded-b-2xl px-3 py-2.5 shadow-lg border border-t-0 border-white/10 grid grid-cols-4 gap-2">
            {(
              [
                { id: 'all', label: 'Todo' },
                { id: 'albums', label: 'Álbumes' },
                { id: 'artists', label: 'Artistas' },
                { id: 'songs', label: 'Canciones' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={`py-2 px-3 rounded-xl text-xs font-semibold text-center transition-all cursor-pointer ${
                  activeFilter === tab.id
                    ? 'bg-[#9E85AB] text-[#20202E] shadow-sm'
                    : 'bg-white/5 text-[#B8B3C7] hover:bg-white/10 hover:text-[#F5F3F8]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Resultados filtrados */}
      {hasAnyResult && (
        <div className="mt-8 space-y-8 animate-fade-up">
          {(activeFilter === 'all' || activeFilter === 'artists') && artists.length > 0 && (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)] mb-3 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#7B6189]" /> Artistas
              </h3>
              <div className="flex flex-wrap gap-2.5">
                {artists.map((artist) => (
                  <button
                    key={artist.artistId}
                    type="button"
                    onClick={() => setQuery(artist.name)}
                    className="px-4 py-2 rounded-full bg-white hover:bg-[#F2EDF5] border border-[var(--border-subtle)] hover:border-[#9E85AB]/50 text-xs font-medium text-[#20202E] flex items-center gap-2 transition-all shadow-sm cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#7B6189]" />
                    <span>{artist.name}</span>
                    {artist.genre && (
                      <span className="text-[11px] text-[var(--text-muted)]">· {artist.genre}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeFilter === 'all' || activeFilter === 'albums') && albums.length > 0 && (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)] mb-3 flex items-center gap-1.5">
                <Disc3 className="w-3.5 h-3.5 text-[#7B6189]" /> Álbumes
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                {albums.map((album) => (
                  <a
                    key={album.itunesId}
                    href={`/album/${album.itunesId}`}
                    className="group card-surface card-surface-hover rounded-2xl p-3 flex flex-col"
                  >
                    <div className="aspect-square rounded-xl overflow-hidden bg-[#F2EDF5] mb-3">
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <h4 className="font-display text-base text-[#20202E] leading-snug line-clamp-1 group-hover:text-[#7B6189] transition-colors">
                      {album.title}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                      {album.artistName}
                    </p>
                    <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-muted)]">
                      <span>{album.releaseYear ?? '—'}</span>
                      <span>{album.trackCount} tracks</span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {(activeFilter === 'all' || activeFilter === 'songs') && songs.length > 0 && (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)] mb-3 flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-[#7B6189]" /> Canciones
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                {songs.map((song) => (
                  <a
                    key={song.trackId}
                    href={`/album/${song.collectionId}`}
                    className="group card-surface card-surface-hover rounded-2xl p-3 flex items-center gap-3"
                  >
                    <img
                      src={song.artworkUrl}
                      alt={song.trackName}
                      className="w-12 h-12 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#20202E] truncate group-hover:text-[#7B6189]">
                        {song.trackName}
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {song.artistName}
                      </p>
                      <p className="text-[10px] text-[var(--text-muted)] truncate">
                        {song.collectionName}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
