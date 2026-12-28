import { describe, expect, test } from 'vitest';
import { auswerten, indexieren } from '../../../src/lib/domain/auswertung.ts';
import type { Auswertung, Sichtung } from '../../../src/lib/domain/typen.ts';
import { kuerzel, sichtung, stammdaten, START, vektoren, zufallsfolge } from './daten.ts';

type Vektor = { name: string; jetzt: number; heimat: string; sichtungen: Sichtung[]; erwartet: Auswertung };

describe('Testvektoren', () => {
  for (const v of vektoren<Vektor[]>('auswertung')) {
    test(v.name, () => {
      expect(auswerten(v.sichtungen, stammdaten, v.heimat, v.jetzt)).toStrictEqual(v.erwartet);
    });
  }
});

function zufallsSichtungen(anzahl: number, codes: string[], saat: number): Sichtung[] {
  const zufall = zufallsfolge(saat);
  return Array.from({ length: anzahl }, (_, i) => {
    // wenige verschiedene Zeitpunkte, damit Gleichstände nach id vorkommen
    const am = START + Math.floor(zufall() * 2000) * 3_600_000;
    const s = sichtung(i, codes[Math.floor(zufall() * codes.length)]!, am, new Date(am).toISOString().slice(0, 10));
    if (zufall() < 0.02) s.geloescht = 1;
    return s;
  });
}

test('die Reihenfolge der Eingabe ändert das Ergebnis nicht', () => {
  const zufall = zufallsfolge(7);
  for (let lauf = 0; lauf < 20; lauf++) {
    const liste = zufallsSichtungen(600, kuerzel.slice(lauf * 20, lauf * 20 + 120).map((k) => k.code), lauf);
    const erwartet = auswerten(liste, stammdaten, '03404', START + 2000 * 3_600_000);
    const gemischt = [...liste];
    for (let i = gemischt.length - 1; i > 0; i--) {
      const j = Math.floor(zufall() * (i + 1));
      [gemischt[i], gemischt[j]] = [gemischt[j]!, gemischt[i]!];
    }
    expect(auswerten(gemischt, stammdaten, '03404', START + 2000 * 3_600_000)).toStrictEqual(erwartet);
  }
});

test('Punkte und Stammgast wie beim schlichten Abspielen', () => {
  const liste = zufallsSichtungen(3000, ['F', 'QLB', 'OS', 'LE', 'M', 'BSB'], 5);
  const sortiert = liste.filter((s) => s.geloescht === 0).sort((a, b) => a.am - b.am || a.id.localeCompare(b.id));
  const tage = new Set<string>();
  const n = new Map<string, number>();
  const stammgast: { id: string; am: number }[] = [];
  let punkte = 0;
  for (const s of sortiert) {
    const zaehler = (n.get(s.code) ?? 0) + 1;
    n.set(s.code, zaehler);
    if (zaehler === 1) punkte += kuerzel.find((k) => k.code === s.code)!.punkte;
    else if (!tage.has(`${s.code} ${s.tag}`)) punkte++;
    tage.add(`${s.code} ${s.tag}`);
    if (zaehler === 25) stammgast.push({ id: `stammgast:${s.code}`, am: s.am });
  }
  const a = auswerten(liste, stammdaten, '03404', START);
  expect(a.punkte).toBe(punkte);
  expect(a.freigeschaltet.filter((f) => f.id.startsWith('stammgast:'))).toStrictEqual(stammgast);
});

test('die Eingabe bleibt unverändert', () => {
  const liste = [sichtung(2, 'QLB'), sichtung(1, 'OS')];
  const vorher = structuredClone(liste);
  auswerten(liste, stammdaten, '03404', START);
  expect(liste).toStrictEqual(vorher);
});

test('neu gilt bis genau 24 Stunden', () => {
  const s = [sichtung(1, 'QLB', START)];
  expect(auswerten(s, stammdaten, '03404', START + 86_400_000).neu).toStrictEqual(['QLB']);
  expect(auswerten(s, stammdaten, '03404', START + 86_400_001).neu).toStrictEqual([]);
});

test('ohne bekannten Heimatkreis gibt es den Nachbarn-Erfolg nicht', () => {
  const a = auswerten([sichtung(1, 'QLB')], stammdaten, '00000', START);
  expect(a.fortschritt['nachbarn']).toStrictEqual({ stand: 0, ziel: 0 });
  expect(a.freigeschaltet.map((f) => f.id)).not.toContain('nachbarn');
});

test('der Index wird je Stammdaten nur einmal gebaut', () => {
  expect(indexieren(stammdaten)).toBe(indexieren(stammdaten));
});

test('20.000 Sichtungen über 700 Kürzel in unter 50 ms (bester aus 15 Läufen)', () => {
  const liste = zufallsSichtungen(20_000, kuerzel.slice(0, 700).map((k) => k.code), 1);
  indexieren(stammdaten);
  // Der beste Lauf misst den Code, die übrigen die Last des Rechners. Die ersten wärmen auf.
  const zeiten = Array.from({ length: 15 }, () => {
    const t = performance.now();
    auswerten(liste, stammdaten, '03404', START);
    return performance.now() - t;
  }).sort((a, b) => a - b);
  console.log(`auswerten, 20.000 Sichtungen: bester ${zeiten[0]!.toFixed(1)} ms`);
  expect(zeiten[0]).toBeLessThan(50);
});
