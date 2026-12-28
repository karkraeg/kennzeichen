// HTTP-Bausteine der API: einheitliche Fehler, Rumpf lesen, Sitzungs-Cookie.
import type { Cookies } from '@sveltejs/kit';
import type { Fehler } from '#lib/vertrag.ts';
import { LAUFZEIT_MS } from './auth.ts';

const TEXTE: Record<Fehler['fehler'], string> = {
  ungueltig: 'Die Anfrage ist ungültig.',
  nicht_angemeldet: 'Bitte neu anmelden.',
  zu_viele_versuche: 'Zu viele Versuche. Bitte später noch einmal probieren.',
  falsche_anmeldung: 'Name oder Kennwort stimmt nicht.',
  zu_gross: 'Die Anfrage ist zu groß.',
  intern: 'Auf dem Server ist etwas schiefgegangen.'
};

export function fehler(status: number, code: Fehler['fehler'], kopf: Record<string, string> = {}): Response {
  const rumpf: Fehler = { fehler: code, text: TEXTE[code] };
  return Response.json(rumpf, { status, headers: { 'cache-control': 'no-store', ...kopf } });
}

/** Der JSON-Rumpf, oder die fertige Fehlerantwort. Die Größengrenze setzt adapter-node (BODY_SIZE_LIMIT). */
export async function rumpfLesen(request: Request): Promise<{ daten: unknown } | { antwort: Response }> {
  try {
    return { daten: await request.json() };
  } catch (e) {
    const zuGross = (e as { status?: number }).status === 413;
    return { antwort: zuGross ? fehler(413, 'zu_gross') : fehler(400, 'ungueltig') };
  }
}

/** `__Host-` verlangt Secure und geht deshalb nur über HTTPS. */
const cookie = (url: URL) => {
  const secure = url.protocol === 'https:';
  return { name: secure ? '__Host-sitzung' : 'sitzung', optionen: { path: '/', httpOnly: true, secure, sameSite: 'lax' } as const };
};

export const tokenLesen = (cookies: Cookies, url: URL) => cookies.get(cookie(url).name);

export function cookieSetzen(cookies: Cookies, url: URL, token: string): void {
  const { name, optionen } = cookie(url);
  cookies.set(name, token, { ...optionen, maxAge: LAUFZEIT_MS / 1000 });
}

export function cookieLoeschen(cookies: Cookies, url: URL): void {
  const { name, optionen } = cookie(url);
  cookies.delete(name, optionen);
}
