// Ablauf der Übertragung nach docs/05-api-sync.md, Abschnitt „Gerät“. Netz, Uhr und Sperre kommen als Parameter.
import { z } from 'zod';
import { Konto, SYNC_MAX, SyncAntwort } from '#lib/vertrag.ts';
import type { Speicher } from './speicher.ts';

// Die CSP verbietet `eval`; ohne diese Einstellung probiert zod es beim ersten Prüfen trotzdem.
z.config({ jitless: true });

export type Netz = (pfad: string, init?: RequestInit) => Promise<Response>;
export type Uhr = {
  jetzt(): number;
  /** ruft `fn` nach `ms` auf und liefert den Abbruch */
  nach(ms: number, fn: () => void): () => void;
};
/** Führt `arbeit` erst aus, wenn keine andere unter derselben Sperre läuft, auch nicht in anderen Tabs. */
export type Sperre = <T>(arbeit: () => Promise<T>) => Promise<T>;

export type Ergebnis = 'fertig' | 'netzfehler' | 'anmeldung' | 'veraltet';

export const echteUhr: Uhr = {
  jetzt: () => Date.now(),
  nach: (ms, fn) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  }
};

/** Web Locks, ohne sie (alte Browser) wenigstens eine Warteschlange im selben Tab. */
export function webSperre(name = 'kennzeichen-sync', locks: LockManager | undefined = globalThis.navigator?.locks): Sperre {
  if (locks) return <T>(arbeit: () => Promise<T>) => locks.request(name, arbeit) as Promise<T>;
  let ende: Promise<unknown> = Promise.resolve();
  return <T>(arbeit: () => Promise<T>) => {
    const lauf = ende.then(arbeit);
    ende = lauf.catch(() => {});
    return lauf;
  };
}

export const ZEITLIMIT_MS = 30_000;
export const WIEDERHOLUNGEN_MS = [5_000, 30_000, 120_000];
const RUNDEN_MAX = 100;

export type LaufUmgebung = {
  speicher: Speicher;
  netz: Netz;
  uhr: Uhr;
  kontoId: number;
  /** falsch, sobald das Gerät ab- oder umgemeldet wurde */
  gueltig: () => boolean;
};

/** Ein vollständiger Lauf: senden und holen, bis nichts mehr offen ist. Nur unter der Sperre aufrufen. */
export async function syncLauf({ speicher, netz, uhr, kontoId, gueltig }: LaufUmgebung): Promise<Ergebnis> {
  if (!gueltig()) return 'veraltet';
  try {
    // Gehört das Cookie noch zu dieser Datenbank? Sonst landeten Einträge im falschen Konto.
    const ich = await netz('/api/ich', { signal: AbortSignal.timeout(ZEITLIMIT_MS) });
    if (ich.status === 401) return 'anmeldung';
    if (!ich.ok) return 'netzfehler';
    if (Konto.parse(await ich.json()).id !== kontoId) return 'anmeldung';

    for (let runde = 0; runde < RUNDEN_MAX; runde++) {
      if (!gueltig()) return 'veraltet';
      const gesendet = await speicher.offene(SYNC_MAX);
      const seit = await speicher.revLesen();
      const a = await netz('/api/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ seit, ...gesendet }),
        signal: AbortSignal.timeout(ZEITLIMIT_MS)
      });
      if (a.status === 401) return 'anmeldung';
      if (!a.ok) return 'netzfehler';
      // Auch eine fremde 200-Seite (WLAN-Anmeldung) oder ein abgerissener Rumpf zählt als Netzfehler.
      const antwort = SyncAntwort.parse(await a.json());
      await speicher.einarbeiten(gesendet, antwort, uhr.jetzt());
      if (antwort.abgelehnt.length) console.warn('Vom Server abgelehnt:', antwort.abgelehnt);
      const rest = await speicher.offene(1);
      if (!antwort.mehr && !rest.sichtungen.length && !rest.saetze.length) return 'fertig';
    }
    return 'netzfehler';
  } catch {
    return 'netzfehler';
  }
}

/** Bündelt die Auslöser eines Tabs, wartet nach Fehlern und sorgt für höchstens einen Lauf gleichzeitig. */
export class SyncDienst {
  #umgebung: LaufUmgebung & { sperre: Sperre; danach?: (ergebnis: Ergebnis) => unknown };
  #laufend: Promise<Ergebnis> | null = null;
  #nochmal = false;
  #versuch = 0;
  #wiederholung: (() => void) | null = null;
  #verzoegert: (() => void) | null = null;
  #beendet = false;

  constructor(umgebung: LaufUmgebung & { sperre: Sperre; danach?: (ergebnis: Ergebnis) => unknown }) {
    this.#umgebung = umgebung;
  }

  /** Auslöser von außen: sofort übertragen, die Wartezeiten beginnen von vorn. */
  anstossen(): Promise<Ergebnis> {
    this.#versuch = 0;
    return this.#starten();
  }

  /** 2 s nach dem letzten Eintrag. */
  nachEintrag(): void {
    this.#verzoegert?.();
    this.#verzoegert = this.#umgebung.uhr.nach(2_000, () => void this.anstossen());
  }

  beenden(): void {
    this.#beendet = true;
    this.#wiederholung?.();
    this.#verzoegert?.();
  }

  #starten(): Promise<Ergebnis> {
    if (this.#beendet) return Promise.resolve('veraltet');
    this.#wiederholung?.();
    this.#wiederholung = null;
    if (this.#laufend) {
      this.#nochmal = true;
      return this.#laufend;
    }
    return (this.#laufend = this.#laufen().finally(() => (this.#laufend = null)));
  }

  async #laufen(): Promise<Ergebnis> {
    const { sperre, danach, uhr, ...rest } = this.#umgebung;
    let ergebnis: Ergebnis;
    do {
      this.#nochmal = false;
      try {
        ergebnis = await sperre(() => syncLauf({ uhr, ...rest }));
        if (!this.#beendet) await danach?.(ergebnis);
      } catch {
        ergebnis = 'netzfehler';
      }
    } while (this.#nochmal && ergebnis === 'fertig' && !this.#beendet);

    if (ergebnis === 'netzfehler' && !this.#beendet) {
      const warten = WIEDERHOLUNGEN_MS[this.#versuch++];
      if (warten !== undefined) this.#wiederholung = uhr.nach(warten, () => void this.#starten());
    } else this.#versuch = 0;
    return ergebnis;
  }
}
