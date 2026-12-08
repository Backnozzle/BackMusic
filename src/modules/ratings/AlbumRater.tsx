import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Play,
  Pause,
  Star,
  SkipForward,
  Heart,
  Share2,
  Video,
  Check,
  Loader2,
  MessageSquare,
  ListMusic,
  Zap,
  Headphones,
  Clock,
  SlidersHorizontal,
  Disc3,
  ArrowUpRight,
} from 'lucide-react';
import type { CachedTrack } from '../../core/db/schema';
import type { AlbumEditorialContext } from '../catalog/albumContext.service';
import { formatCleanScore } from '../../core/utils/formatScore';
import StarRating10 from '../../components/StarRating10';
import ShareCardModal from '../share-card/ShareCardModal';
import VideoExporterModal from '../share-card/VideoExporterModal';

interface InitialTrackRating {
  trackNumber: number;
  score: string;
  tag: 'favorite' | 'skip' | 'none';
  note: string | null;
}

interface AlbumRaterProps {
  album: {
    id: string;
    itunesId: string;
    title: string;
    artistName: string;
    artistItunesId?: string | null;
    coverUrl: string;
    releaseYear: number | null;
    genre: string | null;
    tracks: CachedTrack[];
  };
  initialRating: {
    manualAdjustment: string;
    reviewText: string | null;
    status: 'listened' | 'rotating' | 'backlog';
    finalScore?: string;
  } | null;
  initialTrackRatings: InitialTrackRating[];
  initialFavorited: boolean;
  isLoggedIn: boolean;
  editorial?: AlbumEditorialContext;
}

export default function AlbumRater({
  album,
  initialRating,
  initialTrackRatings,
  initialFavorited,
  isLoggedIn,
  editorial,
}: AlbumRaterProps) {
  const trackMap = new Map(initialTrackRatings.map((t) => [t.trackNumber, t]));

  const [activeTab, setActiveTab] = useState<'quick' | 'tracks'>(
    initialTrackRatings.length > 0 ? 'tracks' : 'quick'
  );

  const [editorialData, setEditorialData] = useState<AlbumEditorialContext | null>(
    editorial ?? null
  );

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      itunesId: album.itunesId,
      title: album.title,
      artistName: album.artistName,
      ...(album.artistItunesId ? { artistItunesId: album.artistItunesId } : {}),
      ...(album.genre ? { genre: album.genre } : {}),
    });

    fetch(`/api/album-context?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setEditorialData(data);
      })
      .catch(() => {});

    return () => controller.abort();
  }, [album.itunesId, album.title, album.artistName, album.artistItunesId, album.genre]);

  const [tracksState, setTracksState] = useState(
    album.tracks.map((t) => {
      const existing = trackMap.get(t.trackNumber);
      return {
        trackNumber: t.trackNumber,
        title: t.title,
        durationMs: t.durationMs,
        previewUrl: t.previewUrl,
        score: existing ? Math.round(Number(existing.score)) : null,
        tag: (existing?.tag ?? 'none') as 'favorite' | 'skip' | 'none',
        note: existing?.note ?? '',
        showNote: Boolean(existing?.note),
      };
    })
  );

  const [manualAlbumScore, setManualAlbumScore] = useState<number | null>(
    initialRating?.finalScore && Number(initialRating.finalScore) > 0
      ? Math.round(Number(initialRating.finalScore))
      : null
  );

  const [adjustment, setAdjustment] = useState<number>(
    initialRating ? Number(initialRating.manualAdjustment) : 0
  );
  const [reviewText, setReviewText] = useState(initialRating?.reviewText ?? '');
  const [status, setStatus] = useState<'listened' | 'rotating' | 'backlog' | null>(
    initialRating ? initialRating.status : null
  );
  const [liked, setLiked] = useState(initialFavorited);

  const [syncState, setSyncState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [savingReview, setSavingReview] = useState(false);
  const [reviewSavedOk, setReviewSavedOk] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [videoOpen, setVideoOpen] = useState(false);

  // Audio y barra de progreso en vivo (30s preview)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTrack, setPlayingTrack] = useState<number | null>(null);
  const [playProgress, setPlayProgress] = useState<number>(0);
  const isFirstMount = useRef(true);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const togglePreview = (trackNumber: number, previewUrl?: string) => {
    if (!previewUrl) return;
    if (playingTrack === trackNumber) {
      audioRef.current?.pause();
      setPlayingTrack(null);
      setPlayProgress(0);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(previewUrl);
    audio.volume = 0.7;
    setPlayProgress(0);

    audio.ontimeupdate = () => {
      if (audio.duration && !Number.isNaN(audio.duration)) {
        setPlayProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
      }
    };
    audio.onended = () => {
      setPlayingTrack(null);
      setPlayProgress(0);
    };

    audio.play();
    audioRef.current = audio;
    setPlayingTrack(trackNumber);
  };

  const scoredTracks = tracksState.filter((t): t is typeof t & { score: number } => t.score !== null);
  const tracksAverage =
    scoredTracks.length > 0
      ? scoredTracks.reduce((acc, item) => acc + item.score, 0) / scoredTracks.length
      : null;

  const finalScore =
    tracksAverage !== null
      ? Math.min(10, Math.max(0, Number((tracksAverage + adjustment).toFixed(1))))
      : manualAlbumScore ?? 0;

  const totalDurationMs = album.tracks.reduce((sum, t) => sum + (t.durationMs || 0), 0);
  const totalMinutes = Math.round(totalDurationMs / 60000);

  const persistRating = useCallback(
    async (overrideStatus?: 'listened' | 'rotating' | 'backlog') => {
      if (!isLoggedIn) {
        window.location.href = '/login';
        return;
      }

      setSyncState('saving');
      try {
        const baseScore = tracksAverage !== null ? tracksAverage : manualAlbumScore ?? 0;
        const appliedAdjustment = tracksAverage !== null ? adjustment : 0;
        const effectiveStatus = overrideStatus ?? status ?? 'listened';

        const res = await fetch('/api/ratings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            albumId: album.id,
            calculatedScore: baseScore.toFixed(2),
            manualAdjustment: appliedAdjustment.toFixed(2),
            finalScore: finalScore.toFixed(2),
            reviewText,
            status: effectiveStatus,
            tracks: tracksState.map((t) => ({
              trackNumber: t.trackNumber,
              trackTitle: t.title,
              score: t.score,
              tag: t.tag,
              note: t.note,
            })),
          }),
        });

        if (res.ok) {
          if (!status) setStatus(effectiveStatus);
          setSyncState('saved');
          setTimeout(() => setSyncState('idle'), 2000);
        }
      } catch {
        setSyncState('idle');
      }
    },
    [
      isLoggedIn,
      tracksAverage,
      manualAlbumScore,
      adjustment,
      status,
      album.id,
      finalScore,
      reviewText,
      tracksState,
    ]
  );

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (!isLoggedIn) return;

    const timer = setTimeout(() => {
      persistRating();
    }, 450);

    return () => clearTimeout(timer);
  }, [manualAlbumScore, tracksState, adjustment]);

  const handleToggleStatus = (targetStatus: 'listened' | 'backlog') => {
    if (!isLoggedIn) {
      window.location.href = '/login';
      return;
    }
    setStatus(targetStatus);
    persistRating(targetStatus);
  };

  const handlePublishReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      window.location.href = '/login';
      return;
    }
    setSavingReview(true);
    try {
      await persistRating(status ?? 'listened');
      setReviewSavedOk(true);
      setTimeout(() => setReviewSavedOk(false), 2500);
    } finally {
      setSavingReview(false);
    }
  };

  const updateTrack = (trackNumber: number, patch: Partial<(typeof tracksState)[0]>) => {
    setTracksState((prev) =>
      prev.map((t) => (t.trackNumber === trackNumber ? { ...t, ...patch } : t))
    );
  };

  const toggleLikeAlbum = async () => {
    if (!isLoggedIn) {
      window.location.href = '/login';
      return;
    }
    const res = await fetch('/api/favorites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tier: 'like',
        entityType: 'album',
        externalId: album.itunesId,
        name: album.title,
        subtitle: album.artistName,
        imageUrl: album.coverUrl,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLiked(data.favorited);
    }
  };

  const formatDuration = (ms: number) => {
    const mins = Math.floor(ms / 60000);
    const secs = Math.floor((ms % 60000) / 1000);
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  return (
    <div className="animate-fade-up">
      {/* Cabecera Editorial del Álbum con Descripción */}
      <div className="card-surface rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row gap-6 md:gap-8 items-center md:items-start">
        <img
          src={album.coverUrl}
          alt={album.title}
          className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl object-cover shadow-xl shrink-0 border border-[var(--border-subtle)]"
        />
        <div className="flex-1 text-center md:text-left min-w-0 w-full">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs text-[#7B6189] font-semibold mb-2">
            <span className="font-mono-tabular">{album.releaseYear ?? '—'}</span>
            <span>·</span>
            <span>{album.genre}</span>
            <span>·</span>
            <span className="font-mono-tabular">{album.tracks.length} pistas</span>
            {totalMinutes > 0 && (
              <>
                <span>·</span>
                <span className="font-mono-tabular">{totalMinutes} min</span>
              </>
            )}

            {syncState === 'saving' && (
              <span className="ml-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <Loader2 className="w-3 h-3 animate-spin text-[#7B6189]" />
                Guardando...
              </span>
            )}
            {syncState === 'saved' && (
              <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-[#7B6189]">
                <Check className="w-3.5 h-3.5" />
                Guardado
              </span>
            )}
          </div>

          <h1 className="font-display text-3xl sm:text-5xl text-[#20202E] leading-tight">
            {album.title}
          </h1>
          <p className="text-base sm:text-lg text-[var(--text-secondary)] mt-1 font-medium">
            {album.artistName}
          </p>

          {editorialData?.summary ? (
            <div className="mt-3 max-w-2xl animate-fade-up">
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {editorialData.summary}
              </p>
              {editorialData.sourceUrl && (
                <a
                  href={editorialData.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 mt-1 text-[11px] font-medium text-[#7B6189] hover:underline"
                >
                  <span>Fuente: Wikipedia</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              )}
            </div>
          ) : null}

          {/* Calificación directa en la card principal */}
          <div className="mt-4 flex flex-col sm:flex-row items-center justify-center md:justify-start gap-3">
            <StarRating10
              value={finalScore}
              readonly={tracksAverage !== null}
              onChange={(val) => {
                if (!isLoggedIn) {
                  window.location.href = '/login';
                  return;
                }
                setManualAlbumScore(val);
                if (!status) setStatus('listened');
              }}
              size="md"
              accentColor="#7B6189"
            />
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular text-base font-bold text-[#20202E]">
                {formatCleanScore(finalScore)}{' '}
                <span className="text-[var(--text-muted)] text-xs font-normal">/ 10</span>
              </span>
              {tracksAverage !== null && (
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#F2EDF5] text-[#7B6189] font-semibold">
                  Promedio pistas
                </span>
              )}
            </div>
          </div>

          {/* Botones de exportación */}
          <div className="mt-5 flex flex-wrap items-center justify-center md:justify-start gap-2.5">
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#FAF9FC] hover:bg-[#F2EDF5] border border-[var(--border-subtle)] hover:border-[#9E85AB]/50 text-xs font-semibold text-[#20202E] flex items-center gap-2 transition-all cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#7B6189]" />
              <span>Card PNG</span>
            </button>

            <button
              type="button"
              onClick={() => setVideoOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-xs font-semibold text-[#F5F3F8] flex items-center gap-2 transition-all shadow-sm cursor-pointer"
            >
              <Video className="w-4 h-4 text-[#9E85AB]" />
              <span>Video</span>
            </button>
          </div>
        </div>
      </div>

      {/* Controles del Tracklist */}
      <div className="mt-8 flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex p-1 rounded-2xl bg-white border border-[var(--border-subtle)] shadow-sm">
          <button
            type="button"
            onClick={() => setActiveTab('quick')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'quick'
                ? 'bg-[#20202E] text-[#F5F3F8] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[#20202E]'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-[#9E85AB]" />
            <span>Vista Simple</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tracks')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              activeTab === 'tracks'
                ? 'bg-[#20202E] text-[#F5F3F8] shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[#20202E]'
            }`}
          >
            <ListMusic className="w-3.5 h-3.5 text-[#9E85AB]" />
            <span>Estudio Track-by-Track</span>
          </button>
        </div>

        <div className="flex items-center gap-4">
          {activeTab === 'tracks' && tracksAverage !== null && (
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] text-xs">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#7B6189]" />
              <span className="text-[var(--text-secondary)]">Cohesión:</span>
              <input
                type="range"
                min={-1}
                max={1}
                step={0.5}
                value={adjustment}
                onChange={(e) => setAdjustment(Number(e.target.value))}
                className="w-20 accent-[#7B6189] cursor-pointer"
              />
              <span className="font-mono-tabular font-semibold text-[#20202E] w-8 text-right">
                {adjustment > 0 ? `+${formatCleanScore(adjustment)}` : formatCleanScore(adjustment)}
              </span>
            </div>
          )}

          {activeTab === 'tracks' && scoredTracks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setTracksState((prev) => prev.map((t) => ({ ...t, score: null })));
              }}
              className="text-xs text-[var(--text-muted)] hover:text-rose-600 transition-colors cursor-pointer"
            >
              Limpiar notas
            </button>
          )}
        </div>
      </div>

      {/* Layout de 2 columnas: Tracks a la izquierda (2/3) + Review y Estado a la derecha (1/3) */}
      <div className="mt-5 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Columna Izquierda: Lista de canciones con barra de progreso de 30s */}
        <div className="lg:col-span-2 card-surface rounded-2xl divide-y divide-[var(--border-subtle)] overflow-hidden">
          {tracksState.map((track) => {
            const isPlayingThis = playingTrack === track.trackNumber;

            return (
              <div
                key={track.trackNumber}
                className={`relative p-4 transition-colors ${
                  isPlayingThis ? 'bg-[#F2EDF5]/75' : 'hover:bg-[#FAF9FC]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                  <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <button
                                      type="button"
                                      disabled={!track.previewUrl}
                                      onClick={() => togglePreview(track.trackNumber, track.previewUrl)}
                                      title={
                                        track.previewUrl
                                          ? `Escuchar muestra de 30s de ${track.title}`
                                          : 'Muestra de audio no disponible'
                                      }
                                      aria-label={`Escuchar muestra de ${track.title}`}
                                      className={`w-8 h-8 rounded-xl border flex items-center justify-center transition-all shrink-0 ${
                                        !track.previewUrl
                                          ? 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[var(--text-muted)]/40 cursor-not-allowed'
                                          : isPlayingThis
                                            ? 'bg-[#20202E] text-[#9E85AB] border-[#20202E] cursor-pointer'
                                            : 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[#7B6189] hover:bg-[#20202E] hover:text-[#9E85AB] cursor-pointer'
                                      }`}
                                    >
                                      {isPlayingThis ? (
                                        <Pause className="w-3.5 h-3.5" />
                                      ) : (
                                        <Play className="w-3.5 h-3.5 ml-0.5" />
                                      )}
                                    </button>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-mono-tabular text-[var(--text-muted)]">
                                          {String(track.trackNumber).padStart(2, '0')}
                                        </span>
                                        <p className="text-sm font-semibold text-[#20202E] truncate">
                                          {track.title}
                                        </p>
                                      </div>
                                      <span className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                                        {formatDuration(track.durationMs)}
                                      </span>
                                    </div>
                                  </div>

                                  {activeTab === 'tracks' && (
                                    <div className="flex items-center justify-between sm:justify-end gap-2 pl-11 sm:pl-0">
                                      <div className="flex items-center gap-1.5 bg-[#FAF9FC] px-2.5 py-1.5 rounded-xl border border-[var(--border-subtle)]">
                                        <StarRating10
                                          value={track.score}
                                          onChange={(newScore) => {
                                            if (!isLoggedIn) {
                                              window.location.href = '/login';
                                              return;
                                            }
                                            updateTrack(track.trackNumber, { score: newScore });
                                            if (!status) setStatus('listened');
                                          }}
                                        />
                                        <span className="w-5 text-right font-mono-tabular text-xs font-bold text-[#20202E]">
                                          {track.score !== null ? formatCleanScore(track.score) : '—'}
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-0.5">
                                        <button
                                          type="button"
                                          title="Canción favorita del álbum"
                                          onClick={() => {
                                            const isAlreadyFav = track.tag === 'favorite';
                                            setTracksState((prev) =>
                                              prev.map((t) => {
                                                if (t.trackNumber === track.trackNumber) {
                                                  return { ...t, tag: isAlreadyFav ? 'none' : 'favorite' };
                                                }
                                                return t.tag === 'favorite' ? { ...t, tag: 'none' } : t;
                                              })
                                            );
                                          }}
                                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                            track.tag === 'favorite'
                                              ? 'bg-[#F2EDF5] border-[#9E85AB] text-[#7B6189]'
                                              : 'border-transparent text-[var(--text-muted)] hover:text-[#20202E]'
                                          }`}
                                        >
                                          <Star
                                            className={`w-3.5 h-3.5 ${track.tag === 'favorite' ? 'fill-current' : ''}`}
                                          />
                                        </button>
                                        <button
                                          type="button"
                                          title="Skip"
                                          onClick={() =>
                                            updateTrack(track.trackNumber, {
                                              tag: track.tag === 'skip' ? 'none' : 'skip',
                                            })
                                          }
                                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                            track.tag === 'skip'
                                              ? 'bg-rose-50 border-rose-300 text-rose-600'
                                              : 'border-transparent text-[var(--text-muted)] hover:text-[#20202E]'
                                          }`}
                                        >
                                          <SkipForward className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          title="Añadir micro-nota"
                                          onClick={() =>
                                            updateTrack(track.trackNumber, { showNote: !track.showNote })
                                          }
                                          className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                            track.note
                                              ? 'text-[#7B6189] border-transparent'
                                              : 'border-transparent text-[var(--text-muted)] hover:text-[#20202E]'
                                          }`}
                                        >
                                          <MessageSquare className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  )}
                                </div>

                {activeTab === 'tracks' && track.showNote && (
                  <div className="mt-2.5 pl-11">
                    <input
                      type="text"
                      value={track.note}
                      onChange={(e) => updateTrack(track.trackNumber, { note: e.target.value })}
                      placeholder="Nota breve sobre esta canción (producción, letra, transición...)"
                      className="w-full px-3 py-1.5 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#9E85AB] focus:bg-white transition-colors"
                    />
                  </div>
                )}

                {/* Línea de progreso de previsualización de 30s en el borde inferior */}
                {isPlayingThis && (
                  <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#9E85AB]/20">
                    <div
                      className="h-full bg-[#7B6189] transition-[width] duration-150 ease-linear"
                      style={{ width: `${playProgress}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Columna Derecha: Módulo de Acciones/Calificación + Módulo de Review */}
        <aside className="space-y-5 sticky top-24">
          {/* Módulo de Estado y Calificación Compacta */}
          <div className="card-surface rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleToggleStatus('listened')}
                className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  status === 'listened' || status === 'rotating'
                    ? 'bg-[#20202E] border-[#20202E] text-[#F5F3F8] shadow-sm'
                    : 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#20202E] hover:border-[#9E85AB]/50'
                }`}
              >
                <Headphones
                  className={`w-5 h-5 ${
                    status === 'listened' || status === 'rotating' ? 'text-[#9E85AB]' : ''
                  }`}
                />
                <span className="text-[11px] font-semibold">Escuchado</span>
              </button>

              <button
                type="button"
                onClick={() => handleToggleStatus('backlog')}
                className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  status === 'backlog'
                    ? 'bg-[#20202E] border-[#20202E] text-[#F5F3F8] shadow-sm'
                    : 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#20202E] hover:border-[#9E85AB]/50'
                }`}
              >
                <Clock className={`w-5 h-5 ${status === 'backlog' ? 'text-[#9E85AB]' : ''}`} />
                <span className="text-[11px] font-semibold">Planeado</span>
              </button>

              <button
                type="button"
                onClick={toggleLikeAlbum}
                className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  liked
                    ? 'bg-[#F2EDF5] border-[#9E85AB] text-[#7B6189]'
                    : 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#20202E] hover:border-[#9E85AB]/50'
                }`}
              >
                <Heart className={`w-5 h-5 ${liked ? 'fill-current' : ''}`} />
                <span className="text-[11px] font-semibold">Me gusta</span>
              </button>
            </div>

            <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-col items-center gap-2">
              <div className="w-full flex items-center justify-between text-xs">
                <span className="text-[var(--text-muted)] font-medium">Tu nota</span>
                <span className="font-mono-tabular font-bold text-sm text-[#20202E]">
                  {formatCleanScore(finalScore)}{' '}
                  <span className="text-[var(--text-muted)] font-normal">/ 10</span>
                </span>
              </div>
              <StarRating10
                value={finalScore}
                readonly={tracksAverage !== null}
                onChange={(val) => {
                  if (!isLoggedIn) {
                    window.location.href = '/login';
                    return;
                  }
                  setManualAlbumScore(val);
                  if (!status) setStatus('listened');
                }}
                size="sm"
              />
            </div>
          </div>

          {/* Módulo de Review */}
          <form onSubmit={handlePublishReview} className="card-surface rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="album-review" className="font-display text-xl text-[#20202E]">
                Review
              </label>
              <button
                type="submit"
                disabled={savingReview}
                className="px-3.5 py-1.5 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                {savingReview ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9E85AB]" />
                ) : reviewSavedOk ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#9E85AB]" />
                    <span>Guardada</span>
                  </>
                ) : (
                  <span>Publicar</span>
                )}
              </button>
            </div>

            <textarea
              id="album-review"
              rows={4}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder="Escribe tu reseña sobre este disco..."
              className="w-full p-3 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#9E85AB] focus:bg-white transition-colors"
            />
          </form>
        </aside>
      </div>

      {/* SECCIÓN INFERIOR: ÁLBUMES RELACIONADOS / MÁS DEL ARTISTA */}
      {editorialData && editorialData.relatedAlbums.length > 0 && (
        <section className="mt-14 pt-10 border-t border-[var(--border-subtle)] animate-fade-up">
          <div className="flex items-end justify-between mb-6">
            <div>
              <span className="text-[11px] font-semibold uppercase tracking-widest text-[#7B6189] flex items-center gap-1.5">
                <Disc3 className="w-3.5 h-3.5" />
                Continuar explorando
              </span>
              <h2 className="font-display text-2xl sm:text-3xl text-[#20202E] mt-0.5">
                Más de {album.artistName} y afines
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {editorialData.relatedAlbums.map((rel, index) => (
              <a
                key={rel.itunesId}
                href={`/album/${rel.itunesId}`}
                style={{ animationDelay: `${index * 60}ms` }}
                className="group relative card-surface rounded-2xl p-3 flex flex-col transition-all duration-300 ease-out hover:-translate-y-2 hover:shadow-[0_18px_35px_-12px_rgba(32,32,46,0.22)] hover:border-[#9E85AB]/60 animate-fade-up"
              >
                {/* Carátula con zoom y acento esquina al hover */}
                <div className="relative aspect-square rounded-xl overflow-hidden bg-[#F2EDF5] mb-3">
                  <img
                    src={rel.coverUrl}
                    alt={rel.title}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#20202E]/70 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end justify-between p-2.5">
                    <span className="font-mono-tabular text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#20202E]/90 text-[#9E85AB]">
                      {rel.releaseYear ?? '—'}
                    </span>
                    <span className="w-6 h-6 rounded-full bg-[#F5F3F8] text-[#20202E] flex items-center justify-center translate-y-2 group-hover:translate-y-0 transition-transform duration-300">
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                <h3 className="font-display text-base text-[#20202E] leading-snug line-clamp-1 group-hover:text-[#7B6189] transition-colors">
                  {rel.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                  {rel.artistName}
                </p>
                <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-muted)]">
                  <span>{rel.releaseYear ?? '—'}</span>
                  <span>{rel.trackCount} tracks</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      <ShareCardModal
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
        album={album}
        tracks={tracksState.map((t) => ({
          trackNumber: t.trackNumber,
          title: t.title,
          score: t.score,
          tag: t.tag,
        }))}
        finalScore={finalScore}
        reviewText={reviewText}
      />

      <VideoExporterModal
        isOpen={videoOpen}
        onClose={() => setVideoOpen(false)}
        album={album}
        tracks={tracksState.map((t) => ({
          trackNumber: t.trackNumber,
          title: t.title,
          score: t.score,
          tag: t.tag,
        }))}
        finalScore={finalScore}
      />
    </div>
  );
}
