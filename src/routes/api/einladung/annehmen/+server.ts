import { json } from '@sveltejs/kit';
import { einladungEinloesen, sitzungAnlegen, sitzungLoeschen } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { cookieSetzen, fehler, rumpfLesen, tokenLesen } from '#lib/server/http.ts';
import { EinladungAnnehmen } from '#lib/vertrag.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

// Ohne Drossel: 32 Zufallsbytes lassen sich nicht durchprobieren.
export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const rumpf = await rumpfLesen(request);
  if ('antwort' in rumpf) return rumpf.antwort;
  const p = EinladungAnnehmen.safeParse(rumpf.daten);
  if (!p.success) return fehler(400, 'ungueltig');

  const jetzt = Date.now();
  const konto = einladungEinloesen(db(), p.data.token, jetzt);
  if (!konto) return fehler(401, 'falsche_anmeldung');

  const alt = tokenLesen(cookies, url);
  if (alt) sitzungLoeschen(db(), alt);
  cookieSetzen(cookies, url, sitzungAnlegen(db(), konto.id, jetzt));
  return json(konto, { headers: { 'cache-control': 'no-store' } });
};
