import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import * as schema from '../db/schema';

const adminEmail = (import.meta.env.ADMIN_EMAIL ?? '').toLowerCase();

async function generateUniqueUsername(email: string): Promise<string> {
  const base =
    email
      .split('@')[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 16) || 'listener';

  let candidate = base;
  let exists = await db
    .select({ username: schema.userProfiles.username })
    .from(schema.userProfiles)
    .where(eq(schema.userProfiles.username, candidate))
    .limit(1);

  while (exists.length > 0) {
    const suffix = Math.floor(100 + Math.random() * 900);
    candidate = `${base}${suffix}`;
    exists = await db
      .select({ username: schema.userProfiles.username })
      .from(schema.userProfiles)
      .where(eq(schema.userProfiles.username, candidate))
      .limit(1);
  }

  return candidate;
}

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: schema.user,
      session: schema.session,
      account: schema.account,
      verification: schema.verification,
    },
  }),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          const username = await generateUniqueUsername(user.email);
          const isAdmin = adminEmail !== '' && user.email.toLowerCase() === adminEmail;

          await db.insert(schema.userProfiles).values({
            userId: user.id,
            username,
            role: isAdmin ? 'admin' : 'member',
            bio: '',
          });
        },
      },
    },
  },
});
