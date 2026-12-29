// Zugangsschutz und einheitliche Antworten für /api/. Die Hüllen liefert adapter-node statisch aus.
import type { Handle } from '@sveltejs/kit/hooks';
import { abgelaufeneLoeschen, sitzungLesen } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { cookieSetzen, fehler, tokenLesen } from '#lib/server/http.ts';

const OHNE_SITZUNG = new Set(['/api/health', '/api/anmelden', '/api/einladung/annehmen']);
const NUR_LESEND = new Set(['GET', 'HEAD', 'OPTIONS']);
const TAG_MS = 24 * 60 * 60 * 1000;
let naechstesAufraeumen = 0;

export const handle: Handle = async ({ event, resolve }) => {
  const { request, url, cookies } = event;
  // Die Route zählt, nicht nur die Schreibweise der Adresse: /%61pi/ich trifft dieselbe Route wie /api/ich.
  const pfad: string = event.route.id ?? url.pathname;
  if (!(pfad === '/api' || pfad.startsWith('/api/') || url.pathname.startsWith('/api/'))) return resolve(event);

  if (!NUR_LESEND.has(request.method)) {
    const eigene = new URL(process.env.ORIGIN || url.origin).origin;
    if (request.headers.get('origin') !== eigene) return fehler(403, 'ungueltig');
    const typ = request.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    if (typ !== 'application/json') return fehler(415, 'ungueltig');
  }

  // Abgelaufene Sitzungen: beim ersten Zugriff nach dem Start, danach täglich.
  const jetzt = Date.now();
  if (jetzt >= naechstesAufraeumen) {
    abgelaufeneLoeschen(db(), jetzt);
    naechstesAufraeumen = jetzt + TAG_MS;
  }

  if (pfad !== '/api/health') {
    const token = tokenLesen(cookies, url);
    const sitzung = token ? sitzungLesen(db(), token, jetzt) : null;
    if (sitzung) {
      event.locals.konto = sitzung.konto;
      if (sitzung.verlaengert) cookieSetzen(cookies, url, token!);
    }
  }
  if (!event.locals.konto && !OHNE_SITZUNG.has(pfad)) return fehler(401, 'nicht_angemeldet');

  const antwort = await resolve(event);
  if (antwort.status >= 400 && !(await istEinheitlich(antwort))) {
    // Antworten von SvelteKit selbst (404, 405, 500) in das Fehlerformat bringen.
    const code = antwort.status === 413 ? 'zu_gross' : antwort.status >= 500 ? 'intern' : 'ungueltig';
    const erlaubt = antwort.headers.get('allow');
    return fehler(antwort.status, code, erlaubt ? { allow: erlaubt } : {});
  }
  antwort.headers.set('cache-control', 'no-store');
  return antwort;
};

async function istEinheitlich(antwort: Response): Promise<boolean> {
  try {
    return typeof (await antwort.clone().json())?.fehler === 'string';
  } catch {
    return false;
  }
}
