// Gemeinsame Testdaten: die gebauten Stammdaten und die verbindlichen Testvektoren.
import { readFileSync } from 'node:fs';
import type { Erfolg, Kreis, Kuerzel, Ortung, Sichtung, Stammdaten } from '../../../src/lib/domain/typen.ts';

const lesen = <T>(pfad: string): T => JSON.parse(readFileSync(pfad, 'utf8')) as T;

export const kuerzel = lesen<Kuerzel[]>('data/dist/kuerzel.json');
export const kreise = lesen<Kreis[]>('data/dist/kreise.json');
export const erfolge = lesen<Erfolg[]>('data/dist/erfolge.json');
export const ortung = lesen<Ortung>('data/dist/ortung.json');
export const stammdaten: Stammdaten = { kuerzel, kreise, erfolge };
export const vektoren = <T>(name: string): T => lesen<T>(`docs/testvektoren/${name}.json`);

export const START = Date.UTC(2026, 6, 1, 8);

export function sichtung(nr: number, code: string, am = START + nr * 60_000, tag = '2026-07-01'): Sichtung {
  return { id: `00000000-0000-4000-8000-${String(nr).padStart(12, '0')}`, code, am, tag, ort: null, geloescht: 0 };
}

/** Wiederholbarer Zufall (mulberry32). */
export function zufallsfolge(saat: number): () => number {
  return () => {
    saat = (saat + 0x6d2b79f5) | 0;
    let t = Math.imul(saat ^ (saat >>> 15), 1 | saat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
