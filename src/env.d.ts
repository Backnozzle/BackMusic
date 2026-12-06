/// <reference path="../.astro/types.d.ts" />

declare namespace App {
  interface Locals {
    user: typeof import('./core/auth/auth').auth.$Infer.Session.user | null;
    session: typeof import('./core/auth/auth').auth.$Infer.Session.session | null;
    profile: typeof import('./core/db/schema').userProfiles.$inferSelect | null;
  }
}
