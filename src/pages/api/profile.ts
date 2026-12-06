import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { user, userProfiles } from '../../core/db/schema';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const { name, avatarUrl, location, bio, instagramUrl, spotifyUrl, websiteUrl } =
    await request.json();

  const cleanAvatar = (avatarUrl || '').trim();
  if (cleanAvatar.length > 350_000) {
    return new Response(
      JSON.stringify({ error: 'La imagen es demasiado pesada' }),
      { status: 400 }
    );
  }

  await Promise.all([
    name?.trim()
      ? db
          .update(user)
          .set({ name: name.trim(), updatedAt: new Date() })
          .where(eq(user.id, locals.user.id))
      : Promise.resolve(),
    db
      .update(userProfiles)
      .set({
        avatarUrl: cleanAvatar,
        location: (location || '').trim(),
        bio: (bio || '').trim().slice(0, 220),
        instagramUrl: (instagramUrl || '').trim(),
        spotifyUrl: (spotifyUrl || '').trim(),
        websiteUrl: (websiteUrl || '').trim(),
        updatedAt: new Date(),
      })
      .where(eq(userProfiles.userId, locals.user.id)),
  ]);

  return new Response(JSON.stringify({ ok: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
