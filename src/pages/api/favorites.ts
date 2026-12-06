import type { APIRoute } from 'astro';
import { and, eq } from 'drizzle-orm';
import { db } from '../../core/db';
import { userFavorites } from '../../core/db/schema';

export const prerender = false;

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) {
    return new Response(JSON.stringify({ error: 'No autorizado' }), { status: 401 });
  }

  try {
    const body = await request.json();
    const {
      tier,
      position,
      entityType = 'album',
      externalId,
      name,
      subtitle,
      imageUrl,
    } = body;

    // 1. MODO TOP 5 (ranuras 1 a 5 del perfil)
    if (tier === 'top5') {
      const slot = Number(position);
      if (!slot || slot < 1 || slot > 5) {
        return new Response(JSON.stringify({ error: 'Posición inválida' }), { status: 400 });
      }

      // Limpiamos siempre la ranura actual primero
      await db
        .delete(userFavorites)
        .where(
          and(
            eq(userFavorites.userId, locals.user.id),
            eq(userFavorites.tier, 'top5'),
            eq(userFavorites.position, slot)
          )
        );

      // Si externalId viene null/vacío, significa que el usuario quiso vaciar la ranura
      if (!externalId) {
        return new Response(JSON.stringify({ ok: true, removed: true }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // Evitamos duplicados: si este álbum ya estaba en otra ranura del Top 5, lo movemos
      await db
        .delete(userFavorites)
        .where(
          and(
            eq(userFavorites.userId, locals.user.id),
            eq(userFavorites.tier, 'top5'),
            eq(userFavorites.externalId, String(externalId))
          )
        );

      await db.insert(userFavorites).values({
        id: crypto.randomUUID(),
        userId: locals.user.id,
        tier: 'top5',
        entityType: String(entityType || 'album'),
        externalId: String(externalId),
        name: String(name || ''),
        subtitle: subtitle ? String(subtitle) : '',
        imageUrl: String(imageUrl || ''),
        position: slot,
      });

      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 2. MODO LIKE (Me gusta en álbumes)
    if (tier === 'like') {
      if (!externalId) {
        return new Response(JSON.stringify({ error: 'externalId requerido' }), { status: 400 });
      }

      const existing = await db
        .select()
        .from(userFavorites)
        .where(
          and(
            eq(userFavorites.userId, locals.user.id),
            eq(userFavorites.tier, 'like'),
            eq(userFavorites.externalId, String(externalId))
          )
        )
        .limit(1);

      if (existing.length > 0) {
        await db.delete(userFavorites).where(eq(userFavorites.id, existing[0].id));
        return new Response(JSON.stringify({ ok: true, favorited: false }), {
          headers: { 'Content-Type': 'application/json' },
        });
      }

      await db.insert(userFavorites).values({
        id: crypto.randomUUID(),
        userId: locals.user.id,
        tier: 'like',
        entityType: String(entityType || 'album'),
        externalId: String(externalId),
        name: String(name || ''),
        subtitle: subtitle ? String(subtitle) : '',
        imageUrl: String(imageUrl || ''),
        position: 0,
      });

      return new Response(JSON.stringify({ ok: true, favorited: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Tier no soportado' }), { status: 400 });
  } catch (err: any) {
      console.error('Error en /api/favorites:', err);
      return new Response(
        JSON.stringify({
          error: err?.message || 'No se pudo actualizar favoritos',
        }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }
};
