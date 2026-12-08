import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Compass, Search, LogOut, LogIn, X, Loader2, Disc3, Sparkles } from 'lucide-react';
import type { SearchAlbumResult, SearchArtistResult } from '../modules/catalog/itunes.service';

interface NavbarDockProps {
  user: {
    name: string;
    profileSlug: string | null;
    avatarUrl: string | null;
  } | null;
  currentPath: string;
}

export default function NavbarDock({ user, currentPath }: NavbarDockProps) {
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);

  // Estado del Buscador Rápido (Command Palette ligero)
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [quickAlbums, setQuickAlbums] = useState<SearchAlbumResult[]>([]);
  const [quickArtists, setQuickArtists] = useState<SearchArtistResult[]>([]);
  const [quickLoading, setQuickLoading] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Auto-ocultar barra al bajar scroll
  useEffect(() => {
    const handleScroll = () => {
      const currentY = window.scrollY;
      if (currentY < 60) {
        setHidden(false);
      } else if (currentY > lastScrollY.current + 8) {
        setHidden(true);
      } else if (currentY < lastScrollY.current - 8) {
        setHidden(false);
      }
      lastScrollY.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Atajo global Cmd+K / Ctrl+K y Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setQuickSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Consulta ligera con debounce al escribir en el buscador rápido
  useEffect(() => {
    if (!quickSearchOpen) return;
    const trimmed = quickQuery.trim();
    if (trimmed.length < 2) {
      setQuickAlbums([]);
      setQuickArtists([]);
      return;
    }

    const timer = setTimeout(async () => {
      setQuickLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = await res.json();
          setQuickAlbums((data.albums || []).slice(0, 6));
          setQuickArtists((data.artists || []).slice(0, 4));
        }
      } finally {
        setQuickLoading(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [quickQuery, quickSearchOpen]);

  const handleSignOut = async () => {
    try {
      const res = await fetch('/api/auth/sign-out', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({}),
      });

      if (res.ok) {
        window.location.replace('/login');
        return;
      }

      // Fallback si Better Auth espera petición sin Content-Type JSON
      await fetch('/api/auth/sign-out', {
        method: 'POST',
        credentials: 'include',
      });
      window.location.replace('/login');
    } catch {
      window.location.reload();
    }
  };

  const openQuickSearch = () => {
    setQuickQuery('');
    setQuickAlbums([]);
    setQuickArtists([]);
    setQuickSearchOpen(true);
  };

  const profileHref = user?.profileSlug ? `/u/${user.profileSlug}` : '/login';
  const isProfileActive = currentPath.startsWith('/u/');

  return (
    <>
      <header
        className={`fixed top-4 left-0 right-0 z-40 flex justify-center px-4 pointer-events-none transition-transform duration-300 ease-out ${
          hidden ? '-translate-y-24' : 'translate-y-0'
        }`}
      >
        <nav
          aria-label="Navegación principal"
          className="pointer-events-auto bg-[#20202E]/95 backdrop-blur-xl border border-white/10 shadow-[0_14px_34px_-10px_rgba(32,32,46,0.35)] rounded-full px-3 py-2 flex items-center gap-1.5 sm:gap-2"
        >
          {/* Marca */}
          <a
            href="/"
            className="flex items-center gap-2 pl-2 pr-3 py-1 rounded-full text-[#F5F3F8] hover:bg-white/5 transition-colors"
          >
            <span className="font-display text-lg tracking-tight leading-none">
              Back<span className="italic text-[#9E85AB]">Music</span>
            </span>
          </a>

          <div className="h-4 w-[1px] bg-white/10" />

          {/* Enlaces centrales */}
          <div className="flex items-center gap-1">
            <a
              href="/explorar"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                currentPath === '/'
                  ? 'bg-[#9E85AB] text-[#20202E] font-semibold shadow-sm'
                  : 'text-[#B8B3C7] hover:text-[#F5F3F8] hover:bg-white/5'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Explorar</span>
            </a>

            <button
              type="button"
              onClick={openQuickSearch}
              title="Búsqueda rápida (Ctrl+K)"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[#B8B3C7] hover:text-[#F5F3F8] hover:bg-white/5 transition-all cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Buscar</span>
            </button>
          </div>

          <div className="h-4 w-[1px] bg-white/10" />

          {/* Usuario: Foto + "Perfil" */}
          {user ? (
            <div className="flex items-center gap-1">
              <a
                href={profileHref}
                className={`flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  isProfileActive
                    ? 'bg-white/15 text-[#F5F3F8]'
                    : 'bg-white/5 hover:bg-white/10 text-[#F5F3F8]'
                }`}
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    className="w-5 h-5 rounded-full object-cover border border-[#9E85AB]/50 shrink-0"
                  />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-[#9E85AB]/25 border border-[#9E85AB]/40 text-[10px] font-bold text-[#9E85AB] flex items-center justify-center shrink-0">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>Perfil</span>
              </a>
              <button
                type="button"
                onClick={handleSignOut}
                title="Cerrar sesión"
                className="p-2 rounded-full text-[#8B879E] hover:text-red-400 hover:bg-white/5 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <a
              href="/login"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#9E85AB] hover:bg-[#AD95B9] text-[#20202E] text-xs font-semibold transition-all shadow-sm"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Entrar</span>
            </a>
          )}
        </nav>
      </header>

      {/* MODAL FLOTANTE: BUSCADOR RÁPIDO GLOBAL */}
      {mounted &&
        quickSearchOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#20202E]/70 backdrop-blur-md flex items-start justify-center pt-20 sm:pt-28 p-4"
            onClick={() => setQuickSearchOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[var(--border-subtle)] rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden"
            >
              {/* Input superior */}
              <div className="relative flex items-center border-b border-[var(--border-subtle)] px-4">
                <Search className="w-4 h-4 text-[#7B6189] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={quickQuery}
                  onChange={(e) => setQuickQuery(e.target.value)}
                  placeholder="Ir rápido a un álbum o artista..."
                  className="w-full px-3 py-4 text-sm text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none bg-transparent"
                />
                {quickLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#7B6189] shrink-0" />
                ) : (
                  <button
                    type="button"
                    onClick={() => setQuickSearchOpen(false)}
                    className="p-1.5 rounded-xl text-[var(--text-muted)] hover:bg-[#F2EDF5] hover:text-[#20202E] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Resultados ligeros */}
              <div className="max-h-96 overflow-y-auto">
                {quickQuery.trim().length < 2 ? (
                  <div className="py-10 px-6 text-center text-xs text-[var(--text-muted)]">
                    Escribe al menos 2 letras para buscar cualquier disco o artista al instante.
                  </div>
                ) : !quickLoading && quickAlbums.length === 0 && quickArtists.length === 0 ? (
                  <div className="py-10 px-6 text-center text-xs text-[var(--text-muted)]">
                    Sin resultados para "{quickQuery}".
                  </div>
                ) : (
                  <div className="p-3 space-y-4">
                    {quickArtists.length > 0 && (
                      <div>
                        <p className="px-2 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                          Artistas
                        </p>
                        <div className="flex flex-wrap gap-1.5 px-1">
                          {quickArtists.map((artist) => (
                            <button
                              key={artist.artistId}
                              type="button"
                              onClick={() => setQuickQuery(artist.name)}
                              className="px-3 py-1.5 rounded-full bg-[#FAF9FC] hover:bg-[#F2EDF5] border border-[var(--border-subtle)] text-xs font-medium text-[#20202E] flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3 text-[#7B6189]" />
                              <span>{artist.name}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {quickAlbums.length > 0 && (
                      <div>
                        <p className="px-2 mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)] flex items-center gap-1">
                          <Disc3 className="w-3 h-3 text-[#7B6189]" /> Álbumes
                        </p>
                        <div className="divide-y divide-[var(--border-subtle)]">
                          {quickAlbums.map((album) => (
                            <a
                              key={album.itunesId}
                              href={`/album/${album.itunesId}`}
                              className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#F2EDF5]/70 transition-colors"
                            >
                              <img
                                src={album.coverUrl}
                                alt={album.title}
                                className="w-11 h-11 rounded-lg object-cover shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-display text-base text-[#20202E] truncate leading-tight">
                                  {album.title}
                                </p>
                                <p className="text-xs text-[var(--text-secondary)] truncate">
                                  {album.artistName} · {album.releaseYear ?? '—'}
                                </p>
                              </div>
                              <span className="text-[11px] font-mono-tabular text-[var(--text-muted)] shrink-0">
                                {album.trackCount} tracks
                              </span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
