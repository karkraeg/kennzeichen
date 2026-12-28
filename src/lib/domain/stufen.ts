// Stufen nach docs/04-spielregeln.md.
import type { Stufe } from './typen.ts';

export const STUFEN_NAMEN = ['offen', 'Bronze', 'Silber', 'Gold'] as const;
/** Ab diesem Zähler gilt die Stufe mit gleichem Index. */
export const STUFEN_AB = [0, 1, 5, 25] as const;

export function stufeVon(n: number): Stufe {
  return n >= STUFEN_AB[3] ? 3 : n >= STUFEN_AB[2] ? 2 : n >= STUFEN_AB[1] ? 1 : 0;
}

/** Nächste Stufe und wie viele Sichtungen noch fehlen, bei Gold `null`. */
export function naechsteStufe(n: number): { stufe: Stufe; name: (typeof STUFEN_NAMEN)[number]; fehlt: number } | null {
  const jetzt = stufeVon(n);
  if (jetzt === 3) return null;
  const stufe = (jetzt + 1) as 1 | 2 | 3;
  return { stufe, name: STUFEN_NAMEN[stufe], fehlt: STUFEN_AB[stufe] - n };
}
