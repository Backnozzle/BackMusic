import type { APIRoute } from 'astro';
import { eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { albumRatings, trackRatings } from '../../core/db/schema';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      albumId,
      calculatedScore,
      manualAdjustment,
      finalScore,
      reviewText,
      status,
      tracks,
    } = body;

    const ratingId = `${locals.user.id}:${albumId}`;

    await db
      .insert(albumRatings)
      .values({
        id: ratingId,
        userId: locals.user.id,
        albumId,
        calculatedScore: String(calculatedScore),
        manualAdjustment: String(manualAdjustment ?? 0),
        finalScore: String(finalScore),
        reviewText: reviewText ?? '',
        status: status ?? 'listened',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: albumRatings.id,
        set: {
          calculatedScore: String(calculatedScore),
          manualAdjustment: String(manualAdjustment ?? 0),
          finalScore: String(finalScore),
          reviewText: reviewText ?? '',
          status: status ?? 'listened',
          updatedAt: new Date(),
        },
      });

    if (Array.isArray(tracks)) {
      await db.delete(trackRatings).where(eq(trackRatings.ratingId, ratingId));

      const ratedTracks = tracks.filter((t: any) => t.score !== null && t.score !== '');
      if (ratedTracks.length > 0) {
        await db.insert(trackRatings).values(
          ratedTracks.map((t: any) => ({
            id: `${ratingId}:t${t.trackNumber}`,
            ratingId,
            trackNumber: t.trackNumber,
            trackTitle: t.trackTitle,
            score: String(t.score),
            tag: t.tag || 'none',
            note: t.note || '',
          }))
        );
      }
    }

    return new Response(JSON.stringify({ ok: true, ratingId }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error(err);
    return new Response(JSON.stringify({ error: 'Error al guardar la calificación' }), {
      status: 500,
    });
  }
};
