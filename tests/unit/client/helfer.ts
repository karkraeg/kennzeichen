// Ein echter Sync-Dienst auf `:memory:`, dazu Geräte mit eigener IndexedDB, Ablage und Uhr.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { stammdatenQuelle } from '../../../src/lib/client/stammdaten.ts';
import type { Netz, Sperre, Uhr } from '../../../src/lib/client/sync.ts';
import { webSperre } from '../../../src/lib/client/sync.ts';
import { Zustand, type Umgebung } from '../../../src/lib/client/zustand.svelte.ts';
import { oeffnen } from '../../../src/lib/server/db.ts';
import { exportieren, synchronisieren } from '../../../src/lib/server/sync.ts';
import { SYNC_MAX, SyncAnfrage } from '../../../src/lib/vertrag.ts';

export const START = Date.UTC(2026, 11, 28, 10);

export class TestUhr implements Uhr {
  zeit = START;
  #wecker = new Set<{ um: number; fn: () => void }>();
  jetzt = () => this.zeit;
  nach = (ms: number, fn: () => void) => {
    const w = { um: this.zeit + ms, fn };
    this.#wecker.add(w);
    return () => void this.#wecker.delete(w);
  };
  /** Stellt die Uhr vor und ruft fällige Wecker der Reihe nach auf. */
  vor(ms: number): void {
    const ziel = this.zeit + ms;
    for (;;) {
      const w = [...this.#wecker].filter((x) => x.um <= ziel).sort((a, b) => a.um - b.um)[0];
      if (!w) break;
      this.#wecker.delete(w);
      this.zeit = w.um;
      w.fn();
    }
    this.zeit = ziel;
  }
}

export type Ausfall = 'anfrage' | 'antwort' | null;

export class TestServer {
  db = oeffnen(':memory:');
  anfragen: { pfad: string; rumpf: string }[] = [];
  /** null heißt: keine gültige Sitzung */
  abgemeldet = false;

  constructor() {
    for (const name of ['familie', 'andere']) this.db.prepare("INSERT INTO konto (name, kennwort, angelegt) VALUES (?, 'x', 0)").run(name);
  }

  daten(konto = 1) {
    return exportieren(this.db, konto);
  }

  /** Eine Verbindung mit eigenem Cookie. */
  verbindung(jetzt: () => number) {
    const v = {
      sitzung: 1 as number | null,
      offline: false,
      stoerung: (_pfad: string): Ausfall => null,
      /** läuft, nachdem der Server verarbeitet hat und bevor die Antwort ankommt */
      unterwegs: null as null | (() => Promise<void>),
      netz: (async (pfad, init) => {
        const rumpf = typeof init?.body === 'string' ? init.body : '';
        this.anfragen.push({ pfad, rumpf });
        if (pfad.startsWith('/daten/')) return new Response(readFileSync(`data/dist/${pfad.slice(7)}`, 'utf8'));
        const ausfall = v.offline ? 'anfrage' : v.stoerung(pfad);
        if (ausfall === 'anfrage') throw new TypeError('Netz weg');
        let antwort: Response;
        if (pfad === '/api/anmelden') {
          const { name, kennwort } = JSON.parse(rumpf);
          const zeile = this.db.prepare('SELECT id, name, heimat FROM konto WHERE name = ?').get(name) as { id: number } | undefined;
          if (zeile && kennwort === 'richtig') {
            v.sitzung = zeile.id;
            this.abgemeldet = false;
            antwort = Response.json(zeile);
          } else antwort = new Response('{}', { status: 401 });
        } else if (this.abgemeldet || v.sitzung === null) antwort = new Response('{}', { status: 401 });
        else if (pfad === '/api/ich') antwort = Response.json(this.db.prepare('SELECT id, name, heimat FROM konto WHERE id = ?').get(v.sitzung));
        else if (pfad === '/api/abmelden') {
          v.sitzung = null;
          antwort = new Response(null, { status: 204 });
        } else {
          const anfrage = SyncAnfrage.parse(JSON.parse(rumpf));
          if (anfrage.sichtungen.length + anfrage.saetze.length > SYNC_MAX) antwort = new Response('{}', { status: 413 });
          else antwort = Response.json(synchronisieren(this.db, v.sitzung, anfrage, jetzt()));
          await v.unterwegs?.();
        }
        if (ausfall === 'antwort') throw new TypeError('Antwort verloren');
        return antwort;
      }) as Netz
    };
    return v;
  }
}

export function ablage() {
  const werte = new Map<string, string>();
  return {
    werte,
    getItem: (k: string) => werte.get(k) ?? null,
    setItem: (k: string, v: string) => void werte.set(k, v),
    removeItem: (k: string) => void werte.delete(k)
  };
}

export function position() {
  const wachen = new Map<number, { ok: PositionCallback; fehler: PositionErrorCallback }>();
  let nr = 0;
  const q = {
    wachen,
    verweigert: false,
    watchPosition: (ok: PositionCallback, fehler?: PositionErrorCallback | null) => {
      wachen.set(++nr, { ok, fehler: fehler! });
      return nr;
    },
    clearWatch: (id: number) => void wachen.delete(id),
    getCurrentPosition: (ok: PositionCallback, fehler?: PositionErrorCallback | null) => {
      if (q.verweigert) fehler!({ code: 1 } as GeolocationPositionError);
      else ok({} as GeolocationPosition);
    },
    melden(lat: number, lon: number, genauigkeit: number, zeit: number) {
      for (const w of wachen.values()) w.ok({ coords: { latitude: lat, longitude: lon, accuracy: genauigkeit }, timestamp: zeit } as GeolocationPosition);
    },
    fehlschlag(code: number) {
      for (const w of [...wachen.values()]) w.fehler({ code } as GeolocationPositionError);
    }
  };
  return q;
}

let geraete = 0;

export type Optionen = { sperre?: Sperre; ablage?: ReturnType<typeof ablage>; praefix?: string; ohneKonto?: boolean; uhr?: TestUhr };

export function geraet(server: TestServer, o: Optionen = {}) {
  const uhr = o.uhr ?? new TestUhr();
  const leitung = server.verbindung(uhr.jetzt);
  const speicherung = o.ablage ?? ablage();
  if (!o.ohneKonto && !o.ablage) speicherung.setItem('konto', JSON.stringify({ id: 1, name: 'familie', heimat: '03404' }));
  const fenster = new EventTarget();
  const dokument = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const pos = position();
  const praefix = o.praefix ?? `test${++geraete}`;
  const umgebung: Umgebung = {
    netz: leitung.netz,
    uhr,
    sperre: o.sperre ?? webSperre(praefix, undefined),
    ablage: speicherung,
    position: pos,
    fenster,
    dokument,
    dbPraefix: praefix
  };
  const zustand = new Zustand(() => umgebung, stammdatenQuelle(leitung.netz));
  return { zustand, uhr, leitung, ablage: speicherung, fenster, dokument, pos, praefix, umgebung };
}

/** Wartet, bis die Bedingung gilt (IndexedDB und Netz laufen in echten Aufgaben). */
export async function bis(bedingung: () => boolean): Promise<void> {
  for (let i = 0; i < 1000; i++) {
    if (bedingung()) return;
    await new Promise((f) => setTimeout(f, 2));
  }
  throw new Error('Bedingung wurde nie wahr');
}
