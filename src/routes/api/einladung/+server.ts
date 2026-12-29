import { json } from '@sveltejs/kit';
import { einladungAnlegen } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { fehler } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = ({ locals }) => {
  if (!locals.konto) return fehler(401, 'nicht_angemeldet');
  return json({ token: einladungAnlegen(db(), locals.konto.id, Date.now()) });
};
