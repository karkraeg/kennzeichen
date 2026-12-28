import { json } from '@sveltejs/kit';
import { kontoLesen } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { fehler } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = ({ locals }) => {
  const konto = locals.konto && kontoLesen(db(), locals.konto.id);
  if (!konto) return fehler(401, 'nicht_angemeldet');
  return json(konto, { headers: { 'cache-control': 'no-store' } });
};
