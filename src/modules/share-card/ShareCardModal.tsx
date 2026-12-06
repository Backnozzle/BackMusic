import React, { useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { Download, X, Star, Loader2 } from 'lucide-react';

export interface ShareTrackItem {
  trackNumber: number;
  title: string;
  score: number | null;
  tag: 'favorite' | 'skip' | 'none';
}

interface ShareCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  album: {
    title: string;
    artistName: string;
    coverUrl: string;
    releaseYear: number | null;
    genre: string | null;
  };
  tracks: ShareTrackItem[];
  finalScore: number;
  reviewText: string;
}

type CardTheme = 'editorial' | 'nocturne' | 'lavender';

export default function ShareCardModal({
  isOpen,
  onClose,
  album,
  tracks,
  finalScore,
  reviewText,
}: ShareCardModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<CardTheme>('editorial');
  const [downloading, setDownloading] = useState(false);

  if (!isOpen) return null;

  const ratedTracks = tracks.filter((t): t is ShareTrackItem & { score: number } => t.score !== null);
  const visibleTracks = tracks.slice(0, 14);
  const roundedAlbumStars = Math.round(finalScore);

  const themes: Record<
    CardTheme,
    { bg: string; surface: string; text: string; muted: string; accent: string; border: string }
  > = {
    editorial: {
      bg: '#FAF9FC',
      surface: '#F2EDF5',
      text: '#20202E',
      muted: '#58556B',
      accent: '#7B6189',
      border: 'rgba(32, 32, 46, 0.1)',
    },
    nocturne: {
      bg: '#20202E',
      surface: '#29293B',
      text: '#F5F3F8',
      muted: '#9D99AE',
      accent: '#9E85AB',
      border: 'rgba(158, 133, 171, 0.22)',
    },
    lavender: {
      bg: '#9E85AB',
      surface: '#8E749C',
      text: '#20202E',
      muted: '#332A3B',
      accent: '#20202E',
      border: 'rgba(32, 32, 46, 0.18)',
    },
  };

  const t = themes[theme];

  const sparkPoints = ratedTracks.map((item, idx) => {
    const x = ratedTracks.length === 1 ? 150 : (idx / (ratedTracks.length - 1)) * 300;
    const y = 36 - (item.score / 10) * 30;
    return `${x},${y}`;
  });

  const handleDownload = async () => {
    if (!cardRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2.5,
        cacheBust: true,
      });
      const link = document.createElement('a');
      link.download = `${album.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error('Error exportando imagen:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#20202E]/70 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-fade-up"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[var(--border-subtle)] rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-base text-[#20202E]">Exportar ficha del álbum</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[#20202E] hover:bg-[#F2EDF5] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector de estilo */}
        <div className="flex flex-wrap items-center gap-2 mb-5">
          {(
            [
              { id: 'editorial', label: 'Marfil Editorial' },
              { id: 'nocturne', label: 'Nocturno (#20202E)' },
              { id: 'lavender', label: 'Malva Dusty (#9E85AB)' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                theme === opt.id
                  ? 'bg-[#20202E] text-[#F5F3F8] border-[#20202E] shadow-sm'
                  : 'bg-[#FAF9FC] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[#9E85AB]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Lienzo exportable */}
        <div className="flex justify-center overflow-x-auto py-3 bg-[#FAF9FC] rounded-2xl border border-[var(--border-subtle)]">
          <div
            ref={cardRef}
            style={{
              backgroundColor: t.bg,
              color: t.text,
              borderColor: t.border,
            }}
            className="w-[430px] shrink-0 rounded-2xl border p-6 shadow-lg"
          >
            <div className="flex gap-4 items-center">
              <img
                src={album.coverUrl}
                alt={album.title}
                crossOrigin="anonymous"
                className="w-24 h-24 rounded-xl object-cover shadow-md shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p
                  style={{ color: t.muted }}
                  className="text-[10px] uppercase tracking-widest font-semibold"
                >
                  {album.releaseYear ?? 'Álbum'} · {album.genre}
                </p>
                <h4 className="font-display text-2xl leading-tight truncate mt-0.5">
                  {album.title}
                </h4>
                <p style={{ color: t.muted }} className="text-xs font-medium truncate mt-0.5">
                  {album.artistName}
                </p>

                {/* 10 estrellas globales del disco */}
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="inline-flex items-center gap-0.5">
                    {Array.from({ length: 10 }, (_, idx) => {
                      const filled = idx + 1 <= roundedAlbumStars;
                      return (
                        <Star
                          key={idx}
                          style={{ color: filled ? t.accent : t.muted }}
                          className={`w-3 h-3 ${filled ? 'fill-current' : 'opacity-25'}`}
                        />
                      );
                    })}
                  </div>
                  <span
                    style={{ color: t.accent }}
                    className="font-mono-tabular text-xs font-bold"
                  >
                    {finalScore.toFixed(1)}
                  </span>
                </div>
              </div>
            </div>

            {ratedTracks.length > 1 && (
              <div
                style={{ backgroundColor: t.surface, borderColor: t.border }}
                className="mt-4 p-3 rounded-xl border"
              >
                <div
                  className="flex items-center justify-between text-[10px] font-medium mb-1"
                  style={{ color: t.muted }}
                >
                  <span>Arco del disco</span>
                  <span className="font-mono-tabular">{ratedTracks.length} pistas</span>
                </div>
                <svg viewBox="0 0 300 40" className="w-full h-8 overflow-visible">
                  <polyline
                    fill="none"
                    stroke={t.accent}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={sparkPoints.join(' ')}
                  />
                </svg>
              </div>
            )}

            <div className="mt-4 space-y-1.5">
              {visibleTracks.map((track) => {
                const trackStars = track.score !== null ? Math.round(track.score) : 0;
                return (
                  <div
                    key={track.trackNumber}
                    className="flex items-center justify-between text-xs py-1 border-b last:border-b-0"
                    style={{ borderColor: t.border }}
                  >
                    <div className="flex items-center gap-2 min-w-0 pr-2">
                      <span style={{ color: t.muted }} className="w-4 text-[10px] font-mono-tabular">
                        {String(track.trackNumber).padStart(2, '0')}
                      </span>
                      <span className="truncate font-medium">{track.title}</span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center gap-[1px]">
                        {Array.from({ length: 10 }, (_, idx) => {
                          const filled = track.score !== null && idx + 1 <= trackStars;
                          return (
                            <Star
                              key={idx}
                              style={{ color: filled ? t.accent : t.muted }}
                              className={`w-2.5 h-2.5 ${filled ? 'fill-current' : 'opacity-20'}`}
                            />
                          );
                        })}
                      </div>
                      <span
                        style={{ color: track.score !== null ? t.text : t.muted }}
                        className="font-mono-tabular font-semibold text-[10px] w-5 text-right"
                      >
                        {track.score !== null ? track.score : '—'}
                      </span>
                    </div>
                  </div>
                );
              })}
              {tracks.length > 14 && (
                <p style={{ color: t.muted }} className="text-[10px] text-center pt-1.5">
                  + {tracks.length - 14} pistas adicionales
                </p>
              )}
            </div>

            {reviewText && (
              <p
                style={{ color: t.muted, borderColor: t.border }}
                className="mt-4 pt-3 border-t text-xs italic line-clamp-2"
              >
                "{reviewText}"
              </p>
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[#F2EDF5] transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="px-5 py-2.5 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] font-semibold text-xs flex items-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#9E85AB]" />
            ) : (
              <Download className="w-4 h-4 text-[#9E85AB]" />
            )}
            <span>Descargar PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
