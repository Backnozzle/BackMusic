import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  numeric,
  jsonb,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ==========================================
// 1. TABLAS DE AUTENTICACIÓN (BETTER AUTH)
// ==========================================
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// ==========================================
// 2. TABLAS DE DOMINIO DE BACKMUSIC
// ==========================================

export const userProfiles = pgTable('user_profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  username: text('username').notNull().unique(),
  avatarUrl: text('avatar_url').default(''),
  location: text('location').default(''),
  bio: text('bio').default(''),
  instagramUrl: text('instagram_url').default(''),
  spotifyUrl: text('spotify_url').default(''),
  websiteUrl: text('website_url').default(''),
  role: text('role', { enum: ['admin', 'member'] }).notNull().default('member'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userFollows = pgTable(
  'user_follows',
  {
    followerId: text('follower_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    followingId: text('following_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('follow_pair_idx').on(table.followerId, table.followingId)]
);

export interface CachedTrack {
  trackNumber: number;
  title: string;
  durationMs: number;
  previewUrl?: string;
}

export const albumsCache = pgTable('albums_cache', {
  id: text('id').primaryKey(),
  itunesId: text('itunes_id').notNull().unique(),
  title: text('title').notNull(),
  artistName: text('artist_name').notNull(),
  artistItunesId: text('artist_itunes_id'),
  coverUrl: text('cover_url').notNull(),
  releaseYear: integer('release_year'),
  genre: text('genre'),
  trackCount: integer('track_count').notNull().default(0),
  tracks: jsonb('tracks').$type<CachedTrack[]>().notNull().default([]),
  cachedAt: timestamp('cached_at').defaultNow().notNull(),
});

export const albumRatings = pgTable(
  'album_ratings',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    albumId: text('album_id')
      .notNull()
      .references(() => albumsCache.id, { onDelete: 'cascade' }),
    calculatedScore: numeric('calculated_score', { precision: 4, scale: 2 })
      .notNull()
      .default('0.00'),
    manualAdjustment: numeric('manual_adjustment', { precision: 3, scale: 2 })
      .notNull()
      .default('0.00'),
    finalScore: numeric('final_score', { precision: 4, scale: 2 }).notNull().default('0.00'),
    reviewText: text('review_text').default(''),
    status: text('status', { enum: ['listened', 'rotating', 'backlog'] })
      .notNull()
      .default('listened'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_album_idx').on(table.userId, table.albumId)]
);

export const trackRatings = pgTable('track_ratings', {
  id: text('id').primaryKey(),
  ratingId: text('rating_id')
    .notNull()
    .references(() => albumRatings.id, { onDelete: 'cascade' }),
  trackNumber: integer('track_number').notNull(),
  trackTitle: text('track_title').notNull(),
  score: numeric('score', { precision: 4, scale: 2 }).notNull(),
  tag: text('tag', { enum: ['favorite', 'skip', 'none'] }).notNull().default('none'),
  note: text('note').default(''),
});

export const userFavorites = pgTable('user_favorites', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  entityType: text('entity_type', { enum: ['artist', 'album'] }).notNull(),
  tier: text('tier', { enum: ['top5', 'like'] }).notNull().default('like'),
  externalId: text('external_id').notNull(),
  name: text('name').notNull(),
  subtitle: text('subtitle').default(''),
  imageUrl: text('image_url').notNull(),
  position: integer('position').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
