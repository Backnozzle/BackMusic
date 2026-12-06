import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  MapPin,
  Globe,
  Music2,
  Edit3,
  UserPlus,
  UserCheck,
  Plus,
  X,
  Search,
  Star,
  Heart,
  Loader2,
  Calendar,
  Upload,
} from 'lucide-react';
import RatingDistributionChart from './RatingDistributionChart';
import { formatCleanScore } from '../core/utils/formatScore';

interface ProfileData {
  userId: string;
  username: string;
  name: string;
  avatarUrl: string;
  location: string;
  bio: string;
  instagramUrl: string;
  spotifyUrl: string;
  websiteUrl: string;
}

interface FavoriteItem {
  id: string;
  tier: 'top5' | 'like';
  externalId: string;
  name: string;
  subtitle: string | null;
  imageUrl: string;
  position: number;
}

interface RatingItem {
  ratingId: string;
  finalScore: string;
  status: 'listened' | 'rotating' | 'backlog';
  reviewText: string | null;
  updatedAt: string;
  itunesId: string;
  title: string;
  artistName: string;
  coverUrl: string;
  releaseYear: number | null;
  genre: string | null;
}

interface ProfileViewProps {
  profile: ProfileData;
  top5: FavoriteItem[];
  likes: FavoriteItem[];
  ratings: RatingItem[];
  followersCount: number;
  followingCount: number;
  isOwnProfile: boolean;
  isFollowingInitial: boolean;
  isLoggedIn: boolean;
}

export default function ProfileView({
  profile,
  top5,
  likes,
  ratings,
  followersCount: initialFollowers,
  followingCount,
  isOwnProfile,
  isFollowingInitial,
  isLoggedIn,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'albums' | 'likes' | 'diary'>('overview');
  const [following, setFollowing] = useState(isFollowingInitial);
  const [followersCount, setFollowersCount] = useState(initialFollowers);
  const [mounted, setMounted] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [formState, setFormState] = useState({
    name: profile.name,
    avatarUrl: profile.avatarUrl,
    location: profile.location,
    bio: profile.bio,
    instagramUrl: profile.instagramUrl,
    spotifyUrl: profile.spotifyUrl,
    websiteUrl: profile.websiteUrl,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [slotModal, setSlotModal] = useState<number | null>(null);
  const [slotFilter, setSlotFilter] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleToggleFollow = async () => {
    if (!isLoggedIn) {
      window.location.href = '/login';
      return;
    }
    const res = await fetch('/api/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetUserId: profile.userId }),
    });
    if (res.ok) {
      const data = await res.json();
      setFollowing(data.following);
      setFollowersCount((c) => (data.following ? c + 1 : c - 1));
    }
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const compressedDataUrl = canvas.toDataURL('image/webp', 0.85);
        setFormState((prev) => ({ ...prev, avatarUrl: compressedDataUrl }));
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formState),
      });
      if (res.ok) {
        const slug = formState.name
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '');
        window.location.href = slug ? `/u/${slug}` : window.location.pathname;
      }
    } finally {
      setSavingProfile(false);
    }
  };

  // Selecciona desde los álbumes ya calificados por el usuario
  const handleSelectTop5 = async (position: number, album: RatingItem | null) => {
    setSavingSlot(true);
    try {
      const res = await fetch('/api/favorites', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tier: 'top5',
          position,
          entityType: 'album',
          externalId: album?.itunesId ?? null,
          name: album?.title ?? '',
          subtitle: album?.artistName ?? '',
          imageUrl: album?.coverUrl ?? '',
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.error('Error guardando Top 5:', errData);
        alert(errData.error || 'No se pudo guardar el favorito. Revisa la consola del servidor.');
        return;
      }

      window.location.reload();
    } finally {
      setSavingSlot(false);
    }
  };

  const filteredRatedAlbums = ratings.filter((r) => {
    if (!slotFilter.trim()) return true;
    const q = slotFilter.toLowerCase();
    return r.title.toLowerCase().includes(q) || r.artistName.toLowerCase().includes(q);
  });

  const currentYear = new Date().getFullYear();
  const thisYearCount = ratings.filter(
    (r) => new Date(r.updatedAt).getFullYear() === currentYear
  ).length;

  const numericScores = ratings.map((r) => Number(r.finalScore)).filter((n) => n > 0);
  const avgRating =
    numericScores.length > 0
      ? numericScores.reduce((a, b) => a + b, 0) / numericScores.length
      : 0;

  const genreCounts = new Map<string, number>();
  ratings.forEach((r) => {
    if (r.genre) genreCounts.set(r.genre, (genreCounts.get(r.genre) || 0) + 1);
  });
  const topGenre =
    [...genreCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Explorador';

  const reviewsWithText = ratings.filter((r) => r.reviewText && r.reviewText.trim().length > 0);

  return (
    <div className="animate-fade-up">
      {/* Cabecera Editorial de Identidad */}
      <section className="card-surface rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row items-center md:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left">
            <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden bg-[#20202E] border-2 border-[#9E85AB]/40 shadow-lg shrink-0 flex items-center justify-center">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="font-display text-3xl text-[#9E85AB]">
                  {profile.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>

            <div className="max-w-lg">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                <h1 className="font-display text-3xl sm:text-4xl text-[#20202E]">
                  {profile.name}
                </h1>

              </div>

              {profile.location && (
                <div className="mt-1.5 flex items-center justify-center sm:justify-start gap-1 text-xs text-[var(--text-secondary)]">
                  <MapPin className="w-3.5 h-3.5 text-[#9E85AB]" />
                  <span>{profile.location}</span>
                </div>
              )}

              {profile.bio && (
                <p className="mt-3 text-sm text-[#20202E]/85 leading-relaxed">
                  {profile.bio}
                </p>
              )}

              {(profile.instagramUrl || profile.spotifyUrl || profile.websiteUrl) && (
                <div className="mt-3.5 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  {profile.instagramUrl && (
                    <a
                      href={
                        profile.instagramUrl.startsWith('http')
                          ? profile.instagramUrl
                          : `https://instagram.com/${profile.instagramUrl.replace('@', '')}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9FC] border border-[var(--border-subtle)] hover:border-[#9E85AB] text-[11px] font-medium text-[#20202E] transition-colors"
                    >
                      <svg
                        className="w-3.5 h-3.5 text-[#7B6189]"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                        <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                        <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                      </svg>
                      <span>Instagram</span>
                    </a>
                  )}
                  {profile.spotifyUrl && (
                    <a
                      href={profile.spotifyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9FC] border border-[var(--border-subtle)] hover:border-[#9E85AB] text-[11px] font-medium text-[#20202E] transition-colors"
                    >
                      <Music2 className="w-3.5 h-3.5 text-[#7B6189]" />
                      <span>Spotify</span>
                    </a>
                  )}
                  {profile.websiteUrl && (
                    <a
                      href={
                        profile.websiteUrl.startsWith('http')
                          ? profile.websiteUrl
                          : `https://${profile.websiteUrl}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9FC] border border-[var(--border-subtle)] hover:border-[#9E85AB] text-[11px] font-medium text-[#20202E] transition-colors"
                    >
                      <Globe className="w-3.5 h-3.5 text-[#7B6189]" />
                      <span>Web</span>
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center md:items-end gap-4 shrink-0">
            {isOwnProfile ? (
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="px-4 py-2 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] text-xs font-semibold flex items-center gap-2 transition-all shadow-sm cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#9E85AB]" />
                <span>Editar perfil</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleFollow}
                className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                  following
                    ? 'bg-[#F2EDF5] border border-[#9E85AB] text-[#7B6189]'
                    : 'bg-[#20202E] text-[#F5F3F8] hover:bg-[#2F2F42]'
                }`}
              >
                {following ? (
                  <>
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Siguiendo</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5 text-[#9E85AB]" />
                    <span>Seguir</span>
                  </>
                )}
              </button>
            )}

            <div className="grid grid-cols-4 gap-2 sm:gap-3 text-center">
              <div className="px-3 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)]">
                <p className="font-mono-tabular text-base font-bold text-[#20202E]">{ratings.length}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Álbumes</p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)]">
                <p className="font-mono-tabular text-base font-bold text-[#7B6189]">{thisYearCount}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{currentYear}</p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)]">
                <p className="font-mono-tabular text-base font-bold text-[#20202E]">{followingCount}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Siguiendo</p>
              </div>
              <div className="px-3 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)]">
                <p className="font-mono-tabular text-base font-bold text-[#20202E]">{followersCount}</p>
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Seguidores</p>
              </div>
            </div>
          </div>
        </div>

        {/* Barra de Pestañas */}
        <div className="mt-7 pt-4 border-t border-[var(--border-subtle)] flex items-center gap-2 overflow-x-auto">
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'albums', label: `Álbumes (${ratings.length})` },
              { id: 'likes', label: `Likes (${likes.length})` },
              { id: 'diary', label: 'Bitácora' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#20202E] text-[#F5F3F8]'
                  : 'text-[var(--text-secondary)] hover:bg-[#F2EDF5] hover:text-[#20202E]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* PESTAÑA OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
          <div className="lg:col-span-2 space-y-10">
            {/* Top 5 Favourites */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                  Top 5 Favourites · Identidad Musical
                </h2>
                {isOwnProfile && (
                  <span className="text-[11px] text-[#7B6189]">Elige entre tus álbumes calificados</span>
                )}
              </div>

              <div className="grid grid-cols-5 gap-2.5 sm:gap-3.5">
                {[1, 2, 3, 4, 5].map((slot) => {
                  const item = top5.find((f) => f.position === slot);

                  if (item) {
                    return (
                      <div key={slot} className="group relative">
                        <a
                          href={`/album/${item.externalId}`}
                          className="block aspect-square rounded-xl overflow-hidden card-surface card-surface-hover"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </a>
                        {isOwnProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              setSlotModal(slot);
                              setSlotFilter('');
                            }}
                            title="Cambiar disco favorito"
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-lg bg-[#20202E]/90 text-[#9E85AB] opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        )}
                        <p className="mt-1.5 text-[11px] font-semibold text-[#20202E] truncate">
                          {item.name}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={slot}
                      type="button"
                      disabled={!isOwnProfile}
                      onClick={() => {
                        if (isOwnProfile) {
                          setSlotModal(slot);
                          setSlotFilter('');
                        }
                      }}
                      className={`aspect-square rounded-xl border border-dashed border-[#9E85AB]/45 bg-[#F2EDF5]/45 flex flex-col items-center justify-center gap-1 text-[#7B6189] transition-colors ${
                        isOwnProfile ? 'hover:bg-[#F2EDF5] cursor-pointer' : 'opacity-50'
                      }`}
                    >
                      <Plus className="w-4 h-4" />
                      <span className="font-mono-tabular text-[10px]">#{slot}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Reseñas Recientes */}
            <section>
              <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)] mb-4">
                Reseñas y Notas
              </h2>
              {reviewsWithText.length === 0 ? (
                <div className="card-surface rounded-2xl p-6 text-xs text-[var(--text-secondary)]">
                  Aún no hay reseñas escritas en este perfil.
                </div>
              ) : (
                <div className="space-y-3">
                  {reviewsWithText.slice(0, 4).map((rev) => (
                    <a
                      key={rev.ratingId}
                      href={`/album/${rev.itunesId}`}
                      className="group card-surface card-surface-hover rounded-2xl p-4 flex gap-4 items-start"
                    >
                      <img
                        src={rev.coverUrl}
                        alt={rev.title}
                        className="w-16 h-16 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-lg text-[#20202E] truncate group-hover:text-[#7B6189] transition-colors">
                            {rev.title}
                          </h3>
                          <span className="font-mono-tabular text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#20202E] text-[#9E85AB]">
                            {formatCleanScore(rev.finalScore)}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {rev.artistName} · {rev.releaseYear ?? '—'}
                        </p>
                        <p className="text-xs text-[#20202E]/85 mt-2 leading-relaxed">
                          {rev.reviewText}
                        </p>
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </section>

            {/* Actividad Reciente */}
            {ratings.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Actividad Reciente
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('albums')}
                    className="text-xs font-semibold text-[#7B6189] hover:underline cursor-pointer"
                  >
                    Ver todos →
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
                  {ratings.slice(0, 6).map((item) => (
                    <a
                      key={item.ratingId}
                      href={`/album/${item.itunesId}`}
                      className="group block"
                    >
                      <div className="aspect-square rounded-xl overflow-hidden card-surface card-surface-hover">
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-tabular">
                        <span className="font-bold text-[#20202E]">
                          {formatCleanScore(item.finalScore)}
                        </span>
                        <Star className="w-3 h-3 fill-[#7B6189] text-[#7B6189]" />
                      </div>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Columna Lateral */}
          <aside className="space-y-6">
            <div className="card-surface rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-primary)]">
                  Tus calificaciones
                </span>
                <span className="font-mono-tabular text-xs font-bold text-[#7B6189]">
                  Media {formatCleanScore(avgRating)}
                </span>
              </div>
              <RatingDistributionChart scores={numericScores} />
              <div className="mt-2 flex justify-between text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                <span>{numericScores.length} calificaciones</span>
              </div>
            </div>

            <div className="card-surface rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                  Bitácora
                </span>
                <Calendar className="w-3.5 h-3.5 text-[#7B6189]" />
              </div>
              {ratings.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Sin registros aún.</p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {ratings.slice(0, 6).map((entry) => {
                    const d = new Date(entry.updatedAt);
                    const month = d.toLocaleDateString('es-CL', { month: 'short' }).toUpperCase();
                    const day = d.getDate();
                    return (
                      <a
                        key={entry.ratingId}
                        href={`/album/${entry.itunesId}`}
                        className="py-2.5 flex items-center gap-3 text-xs hover:text-[#7B6189] transition-colors"
                      >
                        <div className="w-9 text-center shrink-0 font-mono-tabular">
                          <span className="block text-[9px] text-[var(--text-muted)]">{month}</span>
                          <span className="font-bold text-[#20202E]">{day}</span>
                        </div>
                        <span className="truncate font-medium text-[#20202E]">{entry.title}</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* PESTAÑA ÁLBUMES */}
      {activeTab === 'albums' && (
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4 animate-fade-up">
          {ratings.map((item) => (
            <a
              key={item.ratingId}
              href={`/album/${item.itunesId}`}
              className="group card-surface card-surface-hover rounded-2xl p-3"
            >
              <div className="aspect-square rounded-xl overflow-hidden bg-[#F2EDF5] mb-2.5">
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <h3 className="font-display text-sm text-[#20202E] truncate">{item.title}</h3>
              <div className="mt-1 flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="truncate">{item.artistName}</span>
                <span className="font-mono-tabular font-bold text-[#7B6189]">
                  {formatCleanScore(item.finalScore)}
                </span>
              </div>
            </a>
          ))}
        </div>
      )}

      {/* PESTAÑA LIKES */}
      {activeTab === 'likes' && (
        <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4 animate-fade-up">
          {likes.length === 0 ? (
            <p className="col-span-full text-xs text-[var(--text-secondary)]">
              Aún no has marcado álbumes con Me Gusta.
            </p>
          ) : (
            likes.map((item) => (
              <a
                key={item.id}
                href={`/album/${item.externalId}`}
                className="group card-surface card-surface-hover rounded-2xl p-3"
              >
                <div className="aspect-square rounded-xl overflow-hidden bg-[#F2EDF5] mb-2.5 relative">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-[#20202E]/85 text-[#9E85AB] flex items-center justify-center">
                    <Heart className="w-3 h-3 fill-current" />
                  </div>
                </div>
                <h3 className="font-display text-sm text-[#20202E] truncate">{item.name}</h3>
                <p className="text-xs text-[var(--text-secondary)] truncate">{item.subtitle}</p>
              </a>
            ))
          )}
        </div>
      )}

      {/* PESTAÑA BITÁCORA */}
      {activeTab === 'diary' && (
        <div className="mt-8 card-surface rounded-2xl divide-y divide-[var(--border-subtle)] animate-fade-up">
          {ratings.map((item) => (
            <a
              key={item.ratingId}
              href={`/album/${item.itunesId}`}
              className="p-4 flex items-center justify-between gap-4 hover:bg-[#FAF9FC] transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                <span className="font-mono-tabular text-xs text-[var(--text-muted)] w-24 shrink-0">
                  {new Date(item.updatedAt).toLocaleDateString('es-CL')}
                </span>
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="w-11 h-11 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-display text-base text-[#20202E] truncate">{item.title}</p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">{item.artistName}</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-xl bg-[#20202E] font-mono-tabular text-xs font-bold text-[#9E85AB]">
                {formatCleanScore(item.finalScore)}
              </span>
            </a>
          ))}
        </div>
      )}

      {/* MODAL PORTAL: EDITAR PERFIL */}
      {mounted &&
        editOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#20202E]/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setEditOpen(false)}
          >
            <form
              onSubmit={handleSaveProfile}
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[var(--border-subtle)] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 my-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-2xl text-[#20202E]">Editar identidad</h3>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="p-1.5 rounded-xl text-[var(--text-muted)] hover:bg-[#F2EDF5] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#20202E] mb-1">Nombre</label>
                <input
                  type="text"
                  value={formState.name}
                  onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E]"
                />
              </div>

              <div className="flex items-center gap-4 p-3 rounded-2xl bg-[#FAF9FC] border border-[var(--border-subtle)]">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-[#20202E] border border-[#9E85AB]/40 shrink-0 flex items-center justify-center">
                  {formState.avatarUrl ? (
                    <img
                      src={formState.avatarUrl}
                      alt="Vista previa"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="font-display text-lg text-[#9E85AB]">
                      {formState.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#20202E] hover:bg-[#2F2F42] text-[#F5F3F8] text-xs font-semibold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5 text-[#9E85AB]" />
                    <span>Subir desde dispositivo</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarFile}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-[var(--text-muted)] mt-1.5">
                    JPG, PNG o WebP · Se ajusta automáticamente a formato cuadrado
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#20202E] mb-1">Ubicación</label>
                  <input
                    type="text"
                    placeholder="Santiago, Chile"
                    value={formState.location}
                    onChange={(e) => setFormState({ ...formState, location: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#20202E] mb-1">Instagram</label>
                  <input
                    type="text"
                    placeholder="@usuario"
                    value={formState.instagramUrl}
                    onChange={(e) => setFormState({ ...formState, instagramUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#20202E] mb-1">
                    Enlace Spotify
                  </label>
                  <input
                    type="url"
                    placeholder="https://open.spotify.com/..."
                    value={formState.spotifyUrl}
                    onChange={(e) => setFormState({ ...formState, spotifyUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#20202E] mb-1">Sitio web</label>
                  <input
                    type="text"
                    placeholder="tusitio.com"
                    value={formState.websiteUrl}
                    onChange={(e) => setFormState({ ...formState, websiteUrl: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#20202E] mb-1">
                  Biografía (máx. 220 caracteres)
                </label>
                <textarea
                  rows={3}
                  maxLength={220}
                  value={formState.bio}
                  onChange={(e) => setFormState({ ...formState, bio: e.target.value })}
                  placeholder="Qué escuchas, qué buscas en un álbum..."
                  className="w-full p-3 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:bg-[#F2EDF5] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2.5 rounded-xl bg-[#20202E] text-[#F5F3F8] text-xs font-semibold flex items-center gap-2 cursor-pointer"
                >
                  {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9E85AB]" />}
                  <span>Guardar cambios</span>
                </button>
              </div>
            </form>
          </div>,
          document.body
        )}

      {/* MODAL PORTAL: ELEGIR ÁLBUM CALIFICADO PARA TOP 5 */}
      {mounted &&
        slotModal !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-[#20202E]/75 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setSlotModal(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white border border-[var(--border-subtle)] rounded-2xl max-w-md w-full p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h3 className="font-display text-xl text-[#20202E]">
                    Favorito #{slotModal}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Selecciona entre los discos que ya has calificado
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSlotModal(null)}
                  className="p-1.5 rounded-xl text-[var(--text-muted)] hover:bg-[#F2EDF5] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {ratings.length > 0 && (
                <div className="relative mb-3">
                  <Search className="w-4 h-4 text-[#7B6189] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={slotFilter}
                    onChange={(e) => setSlotFilter(e.target.value)}
                    placeholder="Filtrar tus álbumes calificados..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#FAF9FC] border border-[var(--border-subtle)] text-xs text-[#20202E] focus:outline-none focus:border-[#9E85AB]"
                  />
                </div>
              )}

              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {ratings.length === 0 ? (
                  <div className="py-8 text-center">
                    <p className="text-xs text-[var(--text-secondary)]">
                      Aún no tienes álbumes calificados en tu archivo.
                    </p>
                    <a
                      href="/"
                      className="inline-block mt-3 px-4 py-2 rounded-xl bg-[#20202E] text-[#F5F3F8] text-xs font-semibold"
                    >
                      Explorar discos
                    </a>
                  </div>
                ) : filteredRatedAlbums.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                    Ningún álbum calificado coincide con "{slotFilter}".
                  </p>
                ) : (
                  filteredRatedAlbums.map((album) => (
                    <button
                      key={album.ratingId}
                      type="button"
                      disabled={savingSlot}
                      onClick={() => handleSelectTop5(slotModal, album)}
                      className="w-full py-2.5 px-2 flex items-center gap-3 hover:bg-[#F2EDF5] rounded-xl text-left transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <img
                        src={album.coverUrl}
                        alt={album.title}
                        className="w-11 h-11 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-sm text-[#20202E] truncate">{album.title}</p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate">
                          {album.artistName} · {album.releaseYear ?? '—'}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-[#20202E] font-mono-tabular text-xs font-bold text-[#9E85AB]">
                        {formatCleanScore(album.finalScore)}
                      </span>
                    </button>
                  ))
                )}
              </div>

              {top5.some((f) => f.position === slotModal) && (
                <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex justify-end">
                  <button
                    type="button"
                    disabled={savingSlot}
                    onClick={() => handleSelectTop5(slotModal, null)}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    Quitar disco de esta ranura
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
