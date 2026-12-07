import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { X, Video, Download, Play, RotateCcw, Clock, Sparkles, Loader2, Star } from 'lucide-react';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { formatCleanScore } from '../../core/utils/formatScore';

interface TrackItem {
  trackNumber: number;
  title: string;
  score: number | null;
  tag: 'favorite' | 'skip' | 'none';
}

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
  tracks: TrackItem[];
  finalScore: number;
}

type TemplateId = 'editorial-grid' | 'noir-vinyl' | 'mauve-wave';

const TEMPLATES: {
  id: TemplateId;
  label: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  line: string;
}[] = [
  {
    id: 'editorial-grid',
    label: 'Crónica Papel',
    bg: '#F7F5F9',
    surface: '#FFFFFF',
    text: '#20202E',
    muted: '#6E6A7C',
    accent: '#7B6189',
    line: 'rgba(123, 97, 137, 0.14)',
  },
  {
    id: 'noir-vinyl',
    label: 'Vinilo Nocturno',
    bg: '#181822',
    surface: '#222230',
    text: '#F5F3F8',
    muted: '#A39EB2',
    accent: '#B79EC4',
    line: 'rgba(183, 158, 196, 0.14)',
  },
  {
    id: 'mauve-wave',
    label: 'Bruma Malva',
    bg: '#EAE1F0',
    surface: '#F7F3FA',
    text: '#20202E',
    muted: '#5F566E',
    accent: '#6B4E7A',
    line: 'rgba(107, 78, 122, 0.15)',
  },
];

const DURATIONS = [8, 12, 15, 20];

// Resolución Full HD 9:16 (escalada 1.5x desde el diseño base 720x1280)
const BASE_W = 720;
const BASE_H = 1280;
const SCALE = 1.5;
const OUTPUT_W = BASE_W * SCALE; // 1080
const OUTPUT_H = BASE_H * SCALE; // 1920
const FPS = 30;

export default function VideoExporterModal({
  isOpen,
  onClose,
  album,
  tracks,
  finalScore,
}: VideoExporterModalProps) {
  const [templateId, setTemplateId] = useState<TemplateId>('editorial-grid');
  const [durationSec, setDurationSec] = useState<number>(12);
  const [isRecording, setIsRecording] = useState(false);
  const [recordProgress, setRecordProgress] = useState(0);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoExt, setVideoExt] = useState<'mp4' | 'webm'>('mp4');
  const [coverImg, setCoverImg] = useState<HTMLImageElement | null>(null);
  const [mounted, setMounted] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRafRef = useRef<number | null>(null);
  const recordRafRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const startTimeRef = useRef<number>(0);

  const favoriteTrack = tracks.find((t) => t.tag === 'favorite') ?? null;

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (active) setCoverImg(img);
    };
    img.onerror = () => {
      if (active) setCoverImg(null);
    };
    img.src = album.coverUrl;
    return () => {
      active = false;
    };
  }, [isOpen, album.coverUrl]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (recordRafRef.current) cancelAnimationFrame(recordRafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const drawFrame = useCallback(
    (ctx: CanvasRenderingContext2D, progress: number, elapsedSec: number) => {
      const W = BASE_W;
      const H = BASE_H;
      const tpl = TEMPLATES.find((t) => t.id === templateId) || TEMPLATES[0];

      ctx.save();
      ctx.scale(SCALE, SCALE);

      // 1. Fondo base
      ctx.fillStyle = tpl.bg;
      ctx.fillRect(0, 0, W, H);

      // 2. Plantilla gráfica procedimental
      ctx.save();
      if (tpl.id === 'editorial-grid') {
        ctx.strokeStyle = tpl.line;
        ctx.lineWidth = 1;
        const step = 48;
        for (let x = step; x < W; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, H);
          ctx.stroke();
        }
        for (let y = step; y < H; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
        }
        ctx.strokeStyle = tpl.accent;
        ctx.globalAlpha = 0.16;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(W - 40, 120, 260 + Math.sin(elapsedSec * 1.2) * 8, 0, Math.PI * 2);
        ctx.stroke();
      } else if (tpl.id === 'noir-vinyl') {
        ctx.strokeStyle = tpl.line;
        ctx.lineWidth = 1.5;
        for (let r = 140; r <= 620; r += 36) {
          ctx.beginPath();
          ctx.arc(W / 2, 360, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, 'rgba(183, 158, 196, 0.12)');
        grad.addColorStop(0.5, 'rgba(24, 24, 34, 0)');
        grad.addColorStop(1, 'rgba(183, 158, 196, 0.08)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      } else if (tpl.id === 'mauve-wave') {
        ctx.strokeStyle = tpl.line;
        ctx.lineWidth = 2;
        for (let i = 0; i < 7; i++) {
          ctx.beginPath();
          const baseY = 140 + i * 175;
          for (let x = 0; x <= W; x += 20) {
            const y = baseY + Math.sin(x * 0.012 + elapsedSec * 1.6 + i) * 18;
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.restore();

      // 3. Encabezado de marca
      ctx.textAlign = 'left';
      ctx.fillStyle = tpl.accent;
      ctx.font = '700 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('BACKMUSIC · REVIEW REEL', 56, 76);

      ctx.fillStyle = tpl.muted;
      ctx.font = '600 16px ui-monospace, SFMono-Regular, monospace';
      const timeLabel = `${Math.min(durationSec, Math.floor(progress * durationSec))}s / ${durationSec}s`;
      const timeWidth = ctx.measureText(timeLabel).width;
      ctx.fillText(timeLabel, W - 56 - timeWidth, 76);

      // 4. Tarjeta de carátula central
      const cardY = 115;
      const coverSize = 310;
      const coverX = (W - coverSize) / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(24, 24, 34, 0.22)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = tpl.surface;
      ctx.beginPath();
      ctx.roundRect(coverX - 10, cardY - 10, coverSize + 20, coverSize + 20, 28);
      ctx.fill();
      ctx.restore();

      if (coverImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(coverX, cardY, coverSize, coverSize, 22);
        ctx.clip();
        ctx.drawImage(coverImg, coverX, cardY, coverSize, coverSize);
        ctx.restore();
      } else {
        ctx.fillStyle = tpl.accent;
        ctx.beginPath();
        ctx.roundRect(coverX, cardY, coverSize, coverSize, 22);
        ctx.fill();
      }

      // 5. Título del álbum, artista y nota global
      ctx.textAlign = 'center';
      ctx.fillStyle = tpl.text;
      ctx.font = '800 36px Georgia, serif';
      const displayTitle =
        album.title.length > 26 ? `${album.title.slice(0, 25)}…` : album.title;
      ctx.fillText(displayTitle, W / 2, 482);

      ctx.fillStyle = tpl.muted;
      ctx.font = '600 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `${album.artistName}${album.releaseYear ? ` · ${album.releaseYear}` : ''}`,
        W / 2,
        518
      );

      // Badge de puntuación
      const badgeW = 190;
      const badgeH = 44;
      const badgeX = (W - badgeW) / 2;
      const badgeY = 540;
      ctx.fillStyle = tpl.accent;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 14);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 21px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(`NOTA ${formatCleanScore(finalScore)} / 10`, W / 2, badgeY + 29);

      // 6. Lista progresiva de canciones (la favorita lleva el icono ★ en su fila)
      ctx.textAlign = 'left';
      const visibleTracks = tracks.slice(0, 9);
      const listStartY = 616;
      const rowHeight = 62;

      visibleTracks.forEach((track, idx) => {
        const revealThreshold = (idx / Math.max(1, visibleTracks.length)) * 0.72;
        const itemAlpha = Math.min(1, Math.max(0, (progress - revealThreshold) * 5));
        if (itemAlpha <= 0.02) return;

        const y = listStartY + idx * rowHeight;
        const slideOffset = (1 - itemAlpha) * 18;
        const isFav = favoriteTrack?.trackNumber === track.trackNumber;

        ctx.save();
        ctx.globalAlpha = itemAlpha;

        ctx.fillStyle = tpl.surface;
        ctx.beginPath();
        ctx.roundRect(56, y + slideOffset, W - 112, 50, 14);
        ctx.fill();

        if (isFav) {
          ctx.strokeStyle = tpl.accent;
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = tpl.accent;
          ctx.beginPath();
          ctx.roundRect(56, y + slideOffset, 7, 50, [14, 0, 0, 14]);
          ctx.fill();
        }

        // Número de pista
        ctx.fillStyle = tpl.accent;
        ctx.font = '700 16px ui-monospace, SFMono-Regular, monospace';
        ctx.fillText(String(track.trackNumber).padStart(2, '0'), 78, y + 31 + slideOffset);

        // Nombre de canción
        ctx.fillStyle = tpl.text;
        ctx.font = isFav
          ? '700 18px system-ui, -apple-system, sans-serif'
          : '600 18px system-ui, -apple-system, sans-serif';
        const maxLen = isFav ? 27 : 31;
        const cleanTrackTitle =
          track.title.length > maxLen ? `${track.title.slice(0, maxLen - 1)}…` : track.title;
        ctx.fillText(cleanTrackTitle, 118, y + 31 + slideOffset);

        // Solo el icono de estrella para la favorita
        if (isFav) {
          ctx.fillStyle = tpl.accent;
          ctx.font = '700 20px system-ui, -apple-system, sans-serif';
          ctx.fillText('★', W - 154, y + 32 + slideOffset);
        }

        // Nota de la pista
        const scoreStr = track.score !== null ? formatCleanScore(track.score) : '—';
        ctx.fillStyle = isFav ? tpl.accent : tpl.muted;
        ctx.font = '700 18px ui-monospace, SFMono-Regular, monospace';
        const sW = ctx.measureText(scoreStr).width;
        ctx.fillText(scoreStr, W - 78 - sW, y + 31 + slideOffset);

        ctx.restore();
      });

      // 7. Barra de progreso inferior
      ctx.fillStyle = tpl.line;
      ctx.fillRect(56, H - 44, W - 112, 6);
      ctx.fillStyle = tpl.accent;
      ctx.fillRect(56, H - 44, (W - 112) * progress, 6);

      ctx.restore();
    },
    [album, coverImg, durationSec, favoriteTrack, finalScore, templateId, tracks]
  );

  // Bucle de preview continuo
  useEffect(() => {
    if (!isOpen || isRecording) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    startTimeRef.current = performance.now();

    const loop = (now: number) => {
      const elapsedSec = (now - startTimeRef.current) / 1000;
      const loopProgress = (elapsedSec % durationSec) / durationSec;
      drawFrame(ctx, loopProgress, elapsedSec);
      previewRafRef.current = requestAnimationFrame(loop);
    };

    previewRafRef.current = requestAnimationFrame(loop);

    return () => {
      if (previewRafRef.current) {
        cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = null;
      }
    };
  }, [isOpen, isRecording, durationSec, drawFrame]);

  // Motor principal: WebCodecs + mp4-muxer (Full HD 1080x1920 MP4 ultra-rápido)
  const exportWithWebCodecs = async (
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D
  ): Promise<boolean> => {
    if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
      return false;
    }

    const codecCandidates = ['avc1.640028', 'avc1.4d002a', 'avc1.42001f'];
    let supportedCodec: string | null = null;

    for (const codec of codecCandidates) {
      try {
        const support = await VideoEncoder.isConfigSupported({
          codec,
          width: OUTPUT_W,
          height: OUTPUT_H,
          bitrate: 6_500_000,
          framerate: FPS,
        });
        if (support.supported) {
          supportedCodec = codec;
          break;
        }
      } catch {
        continue;
      }
    }

    if (!supportedCodec) return false;

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: OUTPUT_W,
        height: OUTPUT_H,
      },
      fastStart: 'in-memory',
    });

    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        console.error('VideoEncoder error:', err);
      },
    });

    encoder.configure({
      codec: supportedCodec,
      width: OUTPUT_W,
      height: OUTPUT_H,
      bitrate: 6_500_000,
      framerate: FPS,
    });

    const totalFrames = durationSec * FPS;
    const frameDurationUs = Math.round(1_000_000 / FPS);

    for (let i = 0; i < totalFrames; i++) {
      const progress = i / Math.max(1, totalFrames - 1);
      const elapsedSec = i / FPS;

      drawFrame(ctx, progress, elapsedSec);

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });

      encoder.encode(frame, { keyFrame: i % FPS === 0 });
      frame.close();

      // Actualizamos el progreso y cedemos brevemente al hilo UI cada 6 cuadros
      if (i % 6 === 0 || i === totalFrames - 1) {
        setRecordProgress(Math.round(((i + 1) / totalFrames) * 100));
        await new Promise((r) => setTimeout(r, 0));
      }

      // Evitar saturar la cola interna de hardware si el encoder va más lento
      if (encoder.encodeQueueSize > 10) {
        await encoder.flush();
      }
    }

    await encoder.flush();
    encoder.close();
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    setVideoExt('mp4');
    setVideoUrl(url);
    return true;
  };

  // Motor de respaldo: MediaRecorder en tiempo real (.webm)
  const exportWithMediaRecorder = (
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D
  ) => {
    drawFrame(ctx, 0, 0);

    const stream = canvas.captureStream(FPS);
    const videoTrack = stream.getVideoTracks()[0] as MediaStreamTrack & {
      requestFrame?: () => void;
    };

    const mimeCandidates = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm'];
    const selectedMime = mimeCandidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';

    const recorder = selectedMime
      ? new MediaRecorder(stream, { mimeType: selectedMime, videoBitsPerSecond: 6_000_000 })
      : new MediaRecorder(stream);

    recorderRef.current = recorder;
    const chunks: BlobPart[] = [];

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: selectedMime || 'video/webm' });
      const url = URL.createObjectURL(blob);
      setVideoExt('webm');
      setVideoUrl(url);
      setIsRecording(false);
      setRecordProgress(100);
      recorderRef.current = null;
    };

    recorder.start(250);

    const recordStart = performance.now();
    const totalMs = durationSec * 1000;
    let lastShownPct = -1;

    const renderRecordFrame = (now: number) => {
      const elapsedMs = now - recordStart;
      const progress = Math.min(1, elapsedMs / totalMs);
      const pct = Math.round(progress * 100);

      if (pct !== lastShownPct) {
        lastShownPct = pct;
        setRecordProgress(pct);
      }

      drawFrame(ctx, progress, elapsedMs / 1000);
      if (typeof videoTrack?.requestFrame === 'function') {
        videoTrack.requestFrame();
      }

      if (progress < 1) {
        recordRafRef.current = requestAnimationFrame(renderRecordFrame);
      } else {
        recordRafRef.current = null;
        setTimeout(() => {
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        }, 200);
      }
    };

    recordRafRef.current = requestAnimationFrame(renderRecordFrame);
  };

  const handleStartExport = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (previewRafRef.current) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
    if (recordRafRef.current) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (videoUrl) {
      URL.revokeObjectURL(videoUrl);
      setVideoUrl(null);
    }

    setIsRecording(true);
    setRecordProgress(0);

    try {
      const ok = await exportWithWebCodecs(canvas, ctx);
      if (ok) {
        setIsRecording(false);
        setRecordProgress(100);
        return;
      }
    } catch (err) {
      console.warn('WebCodecs no disponible, usando MediaRecorder:', err);
    }

    // Fallback automático si WebCodecs falla o no está soportado
    exportWithMediaRecorder(canvas, ctx);
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#20202E]/65 backdrop-blur-md animate-fade-up"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRecording) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-white rounded-3xl border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col md:flex-row max-h-[90vh]">
        {/* Columna Izquierda: Preview en vivo (9:16 Full HD 1080x1920) */}
        <div className="bg-[#F2EDF5] p-5 flex flex-col items-center justify-center md:w-[320px] shrink-0 border-b md:border-b-0 md:border-r border-[var(--border-subtle)]">
          <div className="relative w-[210px] sm:w-[235px] aspect-[9/16] rounded-2xl overflow-hidden shadow-xl border border-[#9E85AB]/40 bg-[#20202E]">
            <canvas
              ref={canvasRef}
              width={OUTPUT_W}
              height={OUTPUT_H}
              className="w-full h-full object-contain block"
            />
            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#20202E]/80 text-[#F5F3F8] text-[10px] font-semibold tracking-wide">
              {isRecording ? `EXPORTANDO ${recordProgress}%` : 'FULL HD · 1080×1920'}
            </span>
          </div>
        </div>

        {/* Columna Derecha: Controles de Plantilla, Duración y Exportación */}
        <div className="flex-1 p-6 flex flex-col justify-between overflow-y-auto">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-2">
                <Video className="w-5 h-5 text-[#7B6189]" />
                <h3 className="font-display text-2xl text-[#20202E]">
                  Exportar Video Full HD (9:16)
                </h3>
              </div>
              <button
                type="button"
                disabled={isRecording}
                onClick={onClose}
                className="p-1.5 rounded-xl text-[var(--text-muted)] hover:text-[#20202E] hover:bg-[#F2EDF5] transition-colors cursor-pointer disabled:opacity-40"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Indicador de canción favorita activa */}
            <div className="mt-4 p-3 rounded-2xl bg-[#FAF9FC] border border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-xl bg-[#F2EDF5] text-[#7B6189] flex items-center justify-center shrink-0">
                  <Star className="w-3.5 h-3.5 fill-current" />
                </span>
                <div className="min-w-0">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#7B6189]">
                    Canción favorita destacada
                  </span>
                  <span className="block text-xs font-semibold text-[#20202E] truncate">
                    {favoriteTrack
                      ? `${String(favoriteTrack.trackNumber).padStart(2, '0')} · ${favoriteTrack.title}`
                      : 'Ninguna seleccionada (márcala con ★ en el tracklist)'}
                  </span>
                </div>
              </div>
            </div>

            {/* Selector de Plantilla Gráfica */}
            <div className="mt-4">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#7B6189] flex items-center gap-1.5 mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Plantilla Visual</span>
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {TEMPLATES.map((tpl) => {
                  const active = templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={isRecording}
                      onClick={() => {
                        setTemplateId(tpl.id);
                        setVideoUrl(null);
                      }}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[#20202E] border-[#20202E] text-[#F5F3F8] shadow-sm'
                          : 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[#20202E] hover:border-[#9E85AB]'
                      }`}
                    >
                      <span
                        className="block w-5 h-5 rounded-full mb-2 border border-black/10"
                        style={{ backgroundColor: tpl.bg }}
                      />
                      <span className="block text-xs font-semibold leading-tight">
                        {tpl.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selector de Duración */}
            <div className="mt-4">
              <label className="text-xs font-semibold uppercase tracking-wider text-[#7B6189] flex items-center gap-1.5 mb-2">
                <Clock className="w-3.5 h-3.5" />
                <span>Duración del Video</span>
              </label>
              <div className="grid grid-cols-4 gap-2">
                {DURATIONS.map((sec) => {
                  const active = durationSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={isRecording}
                      onClick={() => {
                        setDurationSec(sec);
                        setVideoUrl(null);
                      }}
                      className={`py-2 rounded-xl font-mono-tabular text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-[#20202E] border-[#20202E] text-[#F5F3F8]'
                          : 'bg-[#FAF9FC] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[#20202E] hover:border-[#9E85AB]'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Botones de Acción */}
          <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row gap-2.5">
            {!videoUrl ? (
              <button
                type="button"
                disabled={isRecording}
                onClick={handleStartExport}
                className="w-full py-3 px-4 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer disabled:opacity-75"
              >
                {isRecording ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#9E85AB]" />
                    <span>Renderizando Full HD ({recordProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 text-[#9E85AB] fill-current" />
                    <span>Exportar MP4 Full HD ({durationSec}s)</span>
                  </>
                )}
              </button>
            ) : (
              <>
                <a
                  href={videoUrl}
                  download={`${album.title.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-backmusic.${videoExt}`}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm"
                >
                  <Download className="w-4 h-4 text-[#9E85AB]" />
                  <span>Descargar Video (.{videoExt})</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setVideoUrl(null);
                    setRecordProgress(0);
                  }}
                  className="py-3 px-4 rounded-xl bg-[#FAF9FC] hover:bg-[#F2EDF5] border border-[var(--border-subtle)] text-xs font-semibold text-[#20202E] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Repetir</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
