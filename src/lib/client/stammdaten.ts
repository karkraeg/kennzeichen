// Lädt static/daten/. `kuerzel`, `kreise`, `erfolge` beim Start, alles andere erst bei Bedarf.
import type { Erfolg, Karte, Kreis, Kuerzel, Ortstext, Ortung, Stammdaten } from '#lib/domain/typen.ts';
import type { Netz } from './sync.ts';

export type Meta = { version: string; kuerzel: number; kreise: number; quellen: { was: string; text: string; url: string }[] };

export function stammdatenQuelle(netz: Netz) {
  const geladen = new Map<string, Promise<unknown>>();
  /** Jede Datei einmal; nach einem Fehler beim nächsten Aufruf erneut. */
  function einmal<T>(name: string, holen: () => Promise<T>): Promise<T> {
    let p = geladen.get(name) as Promise<T> | undefined;
    if (!p) {
      p = holen();
      geladen.set(name, p);
      p.catch(() => geladen.delete(name));
    }
    return p;
  }
  const datei = <T>(name: string) =>
    einmal<T>(name, async () => {
      const a = await netz(`/daten/${name}.json`);
      if (!a.ok) throw new Error(`${name}.json: ${a.status}`);
      return (await a.json()) as T;
    });

  return {
    /** Immer dasselbe Objekt, weil `auswerten` den Index je Objekt merkt. */
    laden: () =>
      einmal<Stammdaten>('stammdaten', async () => {
        const [kuerzel, kreise, erfolge] = await Promise.all([datei<Kuerzel[]>('kuerzel'), datei<Kreis[]>('kreise'), datei<Erfolg[]>('erfolge')]);
        return { kuerzel, kreise, erfolge };
      }),
    karte: () => datei<Karte>('karte'),
    ortstexte: () => datei<Record<string, Ortstext>>('ortstexte'),
    ortung: () => datei<Ortung>('ortung'),
    meta: () => datei<Meta>('meta')
  };
}

export const quelle = stammdatenQuelle((pfad, init) => fetch(pfad, init));
export const karteLaden = () => quelle.karte();
export const ortstexteLaden = () => quelle.ortstexte();
export const metaLaden = () => quelle.meta();
