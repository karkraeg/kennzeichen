import { json } from '@sveltejs/kit';
import { kontoPruefen, sitzungAnlegen, sitzungLoeschen } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { Drossel } from '#lib/server/drossel.ts';
import { cookieSetzen, fehler, rumpfLesen, tokenLesen } from '#lib/server/http.ts';
import { Anmeldung } from '#lib/vertrag.ts';
import type { RequestHandler } from './$types';

export const prerender = false;

const drossel = new Drossel();

export const POST: RequestHandler = async ({ request, url, cookies, getClientAddress }) => {
  const rumpf = await rumpfLesen(request);
  if ('antwort' in rumpf) return rumpf.antwort;
  const p = Anmeldung.safeParse(rumpf.daten);
  if (!p.success) return fehler(400, 'ungueltig');

  const jetzt = Date.now();
  const schluessel = [`adresse:${getClientAddress()}`, `name:${p.data.name.toLowerCase()}`];
  const warte = drossel.versuchen(schluessel, jetzt);
  if (warte) return fehler(429, 'zu_viele_versuche', { 'retry-after': String(warte) });

  const konto = await kontoPruefen(db(), p.data.name, p.data.kennwort);
  if (!konto) return fehler(401, 'falsche_anmeldung');
  drossel.zuruecknehmen(schluessel, jetzt);

  const alt = tokenLesen(cookies, url);
  if (alt) sitzungLoeschen(db(), alt);
  cookieSetzen(cookies, url, sitzungAnlegen(db(), konto.id, jetzt));
  return json(konto, { headers: { 'cache-control': 'no-store' } });
};
