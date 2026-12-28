// Hook und Endpunkte zusammen, mit nachgebautem RequestEvent und Datenbank im Speicher.
import type { Cookies, RequestEvent } from '@sveltejs/kit';
import { scryptSync } from 'node:crypto';
import { beforeAll, expect, test } from 'vitest';
import { handle } from '../../../src/hooks.server.ts';
import { db } from '../../../src/lib/server/db.ts';
import * as abmelden from '../../../src/routes/api/abmelden/+server.ts';
import * as anmelden from '../../../src/routes/api/anmelden/+server.ts';
import * as exportRoute from '../../../src/routes/api/export/+server.ts';
import * as ich from '../../../src/routes/api/ich/+server.ts';
import * as sync from '../../../src/routes/api/sync/+server.ts';

const HERKUNFT = 'https://kz.example';
const routen: Record<string, object> = {
  '/api/anmelden': anmelden, '/api/abmelden': abmelden, '/api/ich': ich, '/api/sync': sync, '/api/export': exportRoute
};

beforeAll(() => {
  process.env.DB_PFAD = ':memory:';
  process.env.ORIGIN = HERKUNFT;
  const salz = Buffer.alloc(16, 1);
  const hash = scryptSync('richtig-richtig', salz, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  db().prepare("INSERT INTO konto (name, kennwort, angelegt) VALUES ('familie', ?, 0)")
    .run(['scrypt', 32768, 8, 1, salz.toString('base64url'), hash.toString('base64url')].join('$'));
});

const glas = new Map<string, string>();
let gesetzt: { name: string; optionen: Record<string, unknown> } | undefined;
const cookies = {
  get: (n: string) => glas.get(n),
  set: (name: string, wert: string, optionen: Record<string, unknown>) => { glas.set(name, wert); gesetzt = { name, optionen }; },
  delete: (n: string) => { glas.delete(n); }
} as unknown as Cookies;

type Optionen = { rumpf?: unknown; kopf?: Record<string, string>; adresse?: string; methode?: string; route?: string | null };
async function ruf(pfad: string, { rumpf, kopf, adresse = '10.0.0.1', methode = rumpf === undefined ? 'GET' : 'POST', route = pfad }: Optionen = {}) {
  const url = new URL(pfad, HERKUNFT);
  const request = new Request(url, {
    method: methode,
    headers: kopf ?? (methode === 'GET' ? {} : { origin: HERKUNFT, 'content-type': 'application/json' }),
    body: rumpf === undefined ? undefined : typeof rumpf === 'string' ? rumpf : JSON.stringify(rumpf)
  });
  const event = { request, url, cookies, locals: {}, route: { id: route }, getClientAddress: () => adresse } as unknown as RequestEvent;
  return handle({
    event,
    resolve: async () => {
      const modul = routen[route ?? ''] as Record<string, (e: RequestEvent) => Response | Promise<Response>> | undefined;
      return modul?.[methode]?.(event) ?? new Response('Not found', { status: modul ? 405 : 404 });
    }
  });
}

const login = (name: string, kennwort: string, adresse?: string) => ruf('/api/anmelden', { rumpf: { name, kennwort }, adresse });

test('Ohne Sitzung 401 auf allen API-Pfaden außer health und anmelden, auch kodiert', async () => {
  for (const pfad of ['/api/ich', '/api/sync', '/api/export', '/api/gibtsnicht']) {
    const a = await ruf(pfad);
    expect(a.status).toBe(401);
    expect(await a.json()).toMatchObject({ fehler: 'nicht_angemeldet' });
    expect(a.headers.get('cache-control')).toBe('no-store');
  }
  expect((await ruf('/%61pi/ich', { route: '/api/ich' })).status).toBe(401);
});

test('Anmelden, ich, sync, export, abmelden', async () => {
  const a = await login('Familie', 'richtig-richtig');
  expect(a.status).toBe(200);
  expect(await a.json()).toEqual({ id: 1, name: 'familie', heimat: '03404' });
  expect(gesetzt).toMatchObject({ name: '__Host-sitzung', optionen: { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } });
  expect((await ruf('/api/ich')).status).toBe(200);

  const s = await ruf('/api/sync', { rumpf: { seit: 0, sichtungen: [], saetze: [] } });
  expect(await s.json()).toEqual({ rev: 0, sichtungen: [], saetze: [], mehr: false, abgelehnt: [] });
  expect((await ruf('/api/sync', { rumpf: { seit: -1, sichtungen: [], saetze: [] } })).status).toBe(400);
  expect((await ruf('/api/sync', { rumpf: '{kaputt' })).status).toBe(400);
  const gross = await ruf('/api/sync', { rumpf: { seit: 0, sichtungen: Array(300).fill({}), saetze: Array(201).fill({}) } });
  expect(gross.status).toBe(413);
  expect(await gross.json()).toMatchObject({ fehler: 'zu_gross' });

  const x = await ruf('/api/export');
  expect(x.headers.get('content-disposition')).toMatch(/^attachment; filename="kennzeichen-.*\.json"$/);
  expect(await x.json()).toEqual({ konto: { name: 'familie', heimat: '03404' }, sichtungen: [], saetze: [] });

  const fehlt = await ruf('/api/gibtsnicht');
  expect([fehlt.status, (await fehlt.json()).fehler]).toEqual([404, 'ungueltig']);

  expect((await ruf('/api/abmelden', { rumpf: '' })).status).toBe(204);
  expect(glas.size).toBe(0);
  expect(db().prepare('SELECT count(*) FROM sitzung').pluck().get()).toBe(0);
});

test('Fremder Origin und falscher Inhaltstyp werden abgewiesen', async () => {
  const rumpf = { name: 'familie', kennwort: 'richtig-richtig' };
  for (const [kopf, status] of [
    [{ origin: 'https://boese.example', 'content-type': 'application/json' }, 403],
    [{ 'content-type': 'application/json' }, 403],
    [{ origin: HERKUNFT, 'content-type': 'text/plain' }, 415],
    [{ origin: HERKUNFT }, 415]
  ] as const) {
    const a = await ruf('/api/anmelden', { rumpf, kopf });
    expect(a.status).toBe(status);
    expect(await a.json()).toMatchObject({ fehler: 'ungueltig' });
  }
  expect(db().prepare('SELECT count(*) FROM sitzung').pluck().get()).toBe(0);
});

test('Unbekannter Name und falsches Kennwort sind gleich; der 11. Fehlversuch ergibt 429', async () => {
  const falsch = await login('familie', 'falsch', '10.0.0.2');
  const fremd = await login('niemand', 'falsch', '10.0.0.3');
  expect([falsch.status, fremd.status]).toEqual([401, 401]);
  expect(await falsch.text()).toBe(await fremd.text());

  for (let i = 0; i < 10; i++) expect((await login(`n${i}`, 'falsch', '10.0.0.4')).status).toBe(401);
  const gesperrt = await login('familie', 'richtig-richtig', '10.0.0.4');
  expect(gesperrt.status).toBe(429);
  expect(Number(gesperrt.headers.get('retry-after'))).toBeGreaterThan(0);
  expect(await gesperrt.json()).toMatchObject({ fehler: 'zu_viele_versuche' });

  // auch gleichzeitig abgeschickt, je Name
  const salve = await Promise.all(Array.from({ length: 12 }, (_, i) => login('opfer', 'falsch', `10.1.0.${i}`)));
  expect(salve.filter((a) => a.status === 429)).toHaveLength(2);
});
