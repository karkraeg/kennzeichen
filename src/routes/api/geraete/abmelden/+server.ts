import { andereAbmelden } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { fehler, tokenLesen } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ locals, url, cookies }) => {
  const token = tokenLesen(cookies, url);
  if (!locals.konto || !token) return fehler(401, 'nicht_angemeldet');
  return Response.json({ abgemeldet: andereAbmelden(db(), locals.konto.id, token) });
};
