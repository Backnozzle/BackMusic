import React, { useRef, useState, useEffect } from 'react';
import { X, Video, Download, Play, Loader2, RotateCcw } from 'lucide-react';
import type { ShareTrackItem } from './ShareCardModal';

interface VideoExporterModalProps {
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
}

type VideoTheme = 'nocturne' | 'editorial' | 'lavender';

export default function VideoExporterModal({
  isOpen,
  onClose,
  album,
  tracks,
  finalScore,
}: VideoExporterModalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState<VideoTheme>('nocturne');
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const ratedTracks = tracks.filter((t): t is ShareTrackItem & { score: number } => t.score !== null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  if (!isOpen) return null;

  const palettes: Record<
    VideoTheme,
    { bg: string; card: string; text: string; muted: string; accent: string }
  > = {
    nocturne: {
      bg: '#20202E',
      card: '#2A2A3C',
      text: '#F5F3F8',
      muted: '#9D99AE',
      accent: '#9E85AB',
    },
    editorial: {
      bg: '#FAF9FC',
      card: '#FFFFFF',
      text: '#20202E',
      muted: '#58556B',
      accent: '#7B6189',
    },
    lavender: {
      bg: '#9E85AB',
      card: '#8E749C',
      text: '#20202E',
      muted: '#332A3B',
      accent: '#20202E',
    },
  };

  const loadCoverImage = (url: string): Promise<HTMLImageElement> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  };

  const drawStar = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    spikes: number,
    outerRadius: number,
    innerRadius: number,
    fill: string,
    alpha = 1
  ) => {
    let rot = (Math.PI / 2) * 3;
    const step = Math.PI / spikes;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerRadius);
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
      rot += step;
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
  };

  const roundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.closePath();
  };

  const generateVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || ratedTracks.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    setRecording(true);
    setProgress(0);
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }

    const p = palettes[theme];
    const coverImg = await loadCoverImage(album.coverUrl);

    // Configurar MediaRecorder (preferencia MP4 si el navegador lo soporta, sino WebM)
    const mimeType = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')
      ? 'video/mp4;codecs=avc1'
      : 'video/webm;codecs=vp9';

    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 5_000_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setRecording(false);
      setProgress(100);
    };

    // Tiempos de animación (en milisegundos)
    const visibleTracks = ratedTracks.slice(0, 12);
    const introMs = 900;
    const perTrackMs = 650;
    const outroMs = 2000;
    const totalDuration = introMs + visibleTracks.length * perTrackMs + outroMs;

    recorder.start();
    const startTime = performance.now();

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const pct = Math.min(100, Math.round((elapsed / totalDuration) * 100));
      setProgress(pct);

      // Fondo base 720x1280
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Cabecera con carátula
      const introProgress = Math.min(1, elapsed / introMs);
      const easeIntro = 1 - Math.pow(1 - introProgress, 3);

      ctx.save();
      ctx.globalAlpha = easeIntro;

      // Carátula redondeada
      const coverSize = 180;
      const coverX = 64;
      const coverY = 90 + (1 - easeIntro) * 20;
      roundRect(ctx, coverX, coverY, coverSize, coverSize, 24);
      ctx.clip();
      ctx.drawImage(coverImg, coverX, coverY, coverSize, coverSize);
      ctx.restore();

      // Metadatos y título del álbum
      ctx.save();
      ctx.globalAlpha = easeIntro;
      ctx.fillStyle = p.accent;
      ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        `${album.releaseYear ?? 'ÁLBUM'} · ${(album.genre || '').toUpperCase()}`,
        270,
        130
      );

      ctx.fillStyle = p.text;
      ctx.font = '600 38px "Fraunces", Georgia, serif';
      const titleText = album.title.length > 20 ? album.title.slice(0, 20) + '…' : album.title;
      ctx.fillText(titleText, 270, 180);

      ctx.fillStyle = p.muted;
      ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(album.artistName, 270, 220);
      ctx.restore();

      // Listado progresivo de pistas
      let currentSum = 0;
      let revealedCount = 0;

      visibleTracks.forEach((track, idx) => {
        const trackStart = introMs + idx * perTrackMs;
        if (elapsed < trackStart) return;

        const tProg = Math.min(1, (elapsed - trackStart) / (perTrackMs * 0.85));
        const easeT = 1 - Math.pow(1 - tProg, 3);

        const rowY = 320 + idx * 62;
        const offsetX = (1 - easeT) * 35;

        ctx.save();
        ctx.globalAlpha = easeT;

        // Fila tarjeta
        ctx.fillStyle = p.card;
        roundRect(ctx, 64 + offsetX, rowY, 592, 50, 14);
        ctx.fill();

        // Número y título
        ctx.fillStyle = p.muted;
        ctx.font = '500 16px "JetBrains Mono", monospace';
        ctx.fillText(String(track.trackNumber).padStart(2, '0'), 84 + offsetX, rowY + 31);

        ctx.fillStyle = p.text;
        ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
        const cleanTitle = track.title.length > 24 ? track.title.slice(0, 24) + '…' : track.title;
        ctx.fillText(cleanTitle, 122 + offsetX, rowY + 31);

        // Estrellas progresivas (1 a 10)
        const animatedStars = Math.round(track.score * easeT);
        for (let s = 1; s <= 10; s++) {
          const filled = s <= animatedStars;
          drawStar(
            ctx,
            435 + offsetX + s * 17,
            rowY + 25,
            5,
            7,
            3.2,
            filled ? p.accent : p.muted,
            filled ? 1 : 0.22
          );
        }

        // Puntaje numérico
        ctx.fillStyle = p.text;
        ctx.font = '700 17px "JetBrains Mono", monospace';
        ctx.fillText(String(track.score), 626 + offsetX, rowY + 31);

        ctx.restore();

        if (tProg >= 0.5) {
          currentSum += track.score;
          revealedCount += 1;
        }
      });

      // Tarjeta inferior de promedio en vivo / nota final
      const isOutro = elapsed >= introMs + visibleTracks.length * perTrackMs;
      const liveAvg =
        revealedCount > 0 ? (isOutro ? finalScore : currentSum / revealedCount) : 0;

      ctx.save();
      ctx.fillStyle = p.card;
      roundRect(ctx, 64, 1095, 592, 115, 22);
      ctx.fill();

      ctx.fillStyle = p.muted;
      ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        isOutro ? 'CALIFICACIÓN FINAL DEL ÁLBUM' : 'PROMEDIO EN PROGRESO',
        92,
        1135
      );

      // 10 estrellas finales
      const roundedLive = Math.round(liveAvg);
      for (let s = 1; s <= 10; s++) {
        const filled = s <= roundedLive;
        drawStar(
          ctx,
          75 + s * 28,
          1176,
          5,
          11,
          5,
          filled ? p.accent : p.muted,
          filled ? 1 : 0.22
        );
      }

      ctx.fillStyle = p.accent;
      ctx.font = '700 44px "JetBrains Mono", monospace';
      ctx.fillText(`${liveAvg.toFixed(1)}`, 510, 1178);
      ctx.restore();

      if (elapsed < totalDuration) {
        requestAnimationFrame(renderFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(renderFrame);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#20202E]/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto animate-fade-up"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[var(--border-subtle)] rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Video className="w-4 h-4 text-[#7B6189]" />
            <h3 className="font-semibold text-base text-[#20202E]">
              Exportar Video Progresivo (9:16)
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[#20202E] hover:bg-[#F2EDF5] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selector de estética del video */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {(
            [
              { id: 'nocturne', label: 'Nocturno (#20202E)' },
              { id: 'editorial', label: 'Marfil Editorial' },
              { id: 'lavender', label: 'Malva Dusty (#9E85AB)' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={recording}
              onClick={() => setTheme(opt.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                theme === opt.id
                  ? 'bg-[#20202E] text-[#F5F3F8] border-[#20202E]'
                  : 'bg-[#FAF9FC] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {ratedTracks.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-center text-xs text-[var(--text-secondary)]">
            Califica al menos una canción con estrellas para generar el video progresivo.
          </div>
        ) : (
          <div className="flex flex-col items-center">
            {/* Vista previa del Canvas 9:16 escalado */}
            <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[#20202E] shadow-lg">
              <canvas
                ref={canvasRef}
                width={720}
                height={1280}
                className="w-[240px] h-[426px] block"
              />
            </div>

            {recording && (
              <div className="w-full max-w-xs mt-4">
                <div className="flex justify-between text-[11px] font-mono-tabular text-[var(--text-secondary)] mb-1">
                  <span>Renderizando secuencia...</span>
                  <span>{progress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#F2EDF5] overflow-hidden">
                  <div
                    className="h-full bg-[#7B6189] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={generateVideo}
                disabled={recording}
                className="px-5 py-2.5 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] font-semibold text-xs flex items-center gap-2 transition-all shadow-md cursor-pointer disabled:opacity-50"
              >
                {recording ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#9E85AB]" />
                    <span>Grabando video...</span>
                  </>
                ) : videoUrl ? (
                  <>
                    <RotateCcw className="w-4 h-4 text-[#9E85AB]" />
                    <span>Volver a generar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 text-[#9E85AB]" />
                    <span>Generar animación</span>
                  </>
                )}
              </button>

              {videoUrl && !recording && (
                <a
                  href={videoUrl}
                  download={`${album.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-tiktok.webm`}
                  className="px-5 py-2.5 rounded-xl bg-[#9E85AB] hover:bg-[#B49BC1] text-[#20202E] font-semibold text-xs flex items-center gap-2 transition-all shadow-md"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Video</span>
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
