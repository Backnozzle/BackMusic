import type { APIRoute } from 'astro';
import { and, eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { userFollows } from '../../core/db/schema';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  const { targetUserId } = await request.json();
  if (!targetUserId || targetUserId === locals.user.id) {
    return new Response(JSON.stringify({ error: 'Operación inválida' }), { status: 400 });
  }

  const existing = await db
    .select()
    .from(userFollows)
    .where(
      and(
        eq(userFollows.followerId, locals.user.id),
        eq(userFollows.followingId, targetUserId)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(userFollows)
      .where(
        and(
          eq(userFollows.followerId, locals.user.id),
          eq(userFollows.followingId, targetUserId)
        )
      );
    return new Response(JSON.stringify({ following: false }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }

  await db.insert(userFollows).values({
    followerId: locals.user.id,
    followingId: targetUserId,
  });

  return new Response(JSON.stringify({ following: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
