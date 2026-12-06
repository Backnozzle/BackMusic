import type { APIRoute } from 'astro';
import { auth } from '../../../core/auth/auth';

export const prerender = false;

export const ALL: APIRoute = async (ctx) => {
  return auth.handler(ctx.request);
};
