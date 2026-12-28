import { json } from '@sveltejs/kit';
import { db } from '#lib/server/db.ts';
import { fehler, rumpfLesen } from '#lib/server/http.ts';
import { synchronisieren } from '#lib/server/sync.ts';
import { SYNC_MAX, SyncAnfrage } from '#lib/vertrag.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.konto) return fehler(401, 'nicht_angemeldet');
  const rumpf = await rumpfLesen(request);
  if ('antwort' in rumpf) return rumpf.antwort;
  const p = SyncAnfrage.safeParse(rumpf.daten);
  if (!p.success) return fehler(400, 'ungueltig');
  if (p.data.sichtungen.length + p.data.saetze.length > SYNC_MAX) return fehler(413, 'zu_gross');
  return json(synchronisieren(db(), locals.konto.id, p.data, Date.now()), { headers: { 'cache-control': 'no-store' } });
};
