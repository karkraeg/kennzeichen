import { sitzungLoeschen } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { cookieLoeschen, fehler, tokenLesen } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ locals, url, cookies }) => {
  if (!locals.konto) return fehler(401, 'nicht_angemeldet');
  const token = tokenLesen(cookies, url);
  if (token) sitzungLoeschen(db(), token);
  cookieLoeschen(cookies, url);
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
