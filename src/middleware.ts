import { defineMiddleware } from 'astro:middleware';
import { eq } from 'drizzle-orm';
import { auth } from './core/auth/auth';
import { db } from './core/db';
import { userProfiles } from './core/db/schema';

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname } = context.url;

  if (pathname.startsWith('/api/search') || pathname.startsWith('/_astro')) {
    context.locals.user = null;
    context.locals.session = null;
    context.locals.profile = null;
    return next();
  }

  const sessionData = await auth.api.getSession({
    headers: context.request.headers,
  });

  if (sessionData) {
    context.locals.user = sessionData.user;
    context.locals.session = sessionData.session;

    const [profile] = await db
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, sessionData.user.id))
      .limit(1);

    context.locals.profile = profile ?? null;
  } else {
    context.locals.user = null;
    context.locals.session = null;
    context.locals.profile = null;
  }

  return next();
});
