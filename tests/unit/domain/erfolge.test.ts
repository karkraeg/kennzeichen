import { expect, test } from 'vitest';
import { auswerten } from '../../../src/lib/domain/auswertung.ts';
import { erfolgFinden, erfolgsAnzeige, platzhalterErsetzen } from '../../../src/lib/domain/erfolge.ts';
import type { Sichtung } from '../../../src/lib/domain/typen.ts';
import { sichtung, stammdaten, START } from './daten.ts';

const anzeige = (s: Sichtung[]) => erfolgsAnzeige(auswerten(s, stammdaten, '03404', START), stammdaten);

test('ohne Sichtungen: nichts zuletzt, drei offene in Dateireihenfolge', () => {
  const a = anzeige([]);
  expect(a.zuletzt).toBeNull();
  expect(a.erreicht).toStrictEqual([]);
  expect(a.fastGeschafft.map((e) => e.id)).toStrictEqual(['erster-fund', 'anzahl-50', 'anzahl-100']);
});

test('zuletzt, erreicht (neueste zuerst) und fast geschafft nach Anteil', () => {
  const liste = Array.from({ length: 25 }, (_, i) => sichtung(i + 1, 'F'));
  liste.push(sichtung(100, 'LE'));
  const a = anzeige(liste);
  expect(a.zuletzt?.id).toBe('rar');
  expect(a.erreicht.map((e) => e.id)).toStrictEqual(['stammgast:F', 'erster-fund']);
  expect(a.fastGeschafft).toHaveLength(3);
  const anteile = a.fastGeschafft.map((e) => e.stand! / e.ziel!);
  expect(anteile).toStrictEqual([...anteile].sort((x, y) => y - x));
  expect(a.fastGeschafft.map((e) => e.erfolg.regel.art)).not.toContain('jeKuerzel');
});

test('Platzhalter im Erfolg je Kürzel', () => {
  const a = anzeige(Array.from({ length: 37 }, (_, i) => sichtung(i + 1, 'F')));
  expect(a.zuletzt).toMatchObject({ id: 'stammgast:F', code: 'F', name: 'Stammgast Frankfurt am Main', text: 'F schon 37× gesehen' });
  expect(platzhalterErsetzen('{name} {code} {n} {n} {x}', { name: 'A', code: 'B', n: 3 })).toBe('A B 3 3 {x}');
});

test('einzelnen Erfolg für die Treffer-Ansicht auflösen', () => {
  const a = auswerten([sichtung(1, 'LE')], stammdaten, '03404', START);
  expect(erfolgFinden('rar', a, stammdaten)).toMatchObject({ name: 'Seltener Vogel', am: START + 60_000 });
  expect(erfolgFinden('gibt-es-nicht', a, stammdaten)).toBeNull();
});

test('jeder Erfolg ist sichtbar, erreicht oder offen', () => {
  const a = anzeige([sichtung(1, 'F'), sichtung(2, 'F')]);
  const sichtbar = [a.zuletzt!, ...a.erreicht, ...a.fastGeschafft, ...a.offen].map((e) => e.erfolg.id);
  expect(sichtbar.sort()).toStrictEqual(stammdaten.erfolge.map((e) => e.id).sort());
  expect(a.offen.at(-1)).toMatchObject({ name: 'Stammgast', stand: 2, ziel: 25 });
});
