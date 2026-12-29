import { expect, test } from 'vitest';
import { eingabeBereinigen, naechsteBuchstaben, sammlungSuchen, vorschlaege } from '../../../src/lib/domain/suche.ts';
import { kuerzel } from './daten.ts';

test('Eingabe wird bereinigt', () => {
  expect(eingabeBereinigen('qlb')).toBe('QLB');
  expect(eingabeBereinigen(' g ö-1 2')).toBe('GÖ');
  expect(eingabeBereinigen('gö')).toBe('GÖ'); // zerlegter Umlaut
  expect(eingabeBereinigen('Osnabrück')).toBe('OSN');
  expect(eingabeBereinigen('ß!é')).toBe('');
});

test('Vorschläge: kürzere zuerst, dann alphabetisch, höchstens drei, mit Zähler', () => {
  const v = vorschlaege('m', kuerzel, { MS: 34 });
  expect(v).toHaveLength(3);
  expect(v[0]).toMatchObject({ kuerzel: { code: 'M' }, zaehler: 0 });
  const alle = kuerzel.map((k) => k.code).filter((c) => c.startsWith('M'));
  alle.sort((a, b) => a.length - b.length || a.localeCompare(b, 'de'));
  expect(v.map((x) => x.kuerzel.code)).toStrictEqual(alle.slice(0, 3));
  expect(vorschlaege('MS', kuerzel, { MS: 34 })[0]?.zaehler).toBe(34);
});

test('Vorschläge ohne Eingabe oder ohne Treffer sind leer', () => {
  expect(vorschlaege('', kuerzel, {})).toStrictEqual([]);
  expect(vorschlaege('XXX', kuerzel, {})).toStrictEqual([]);
});

const codes = (eingabe: string) => sammlungSuchen(eingabe, kuerzel).map((k) => k.code);

test('goettingen, Göttingen und GÖ finden dasselbe', () => {
  for (const eingabe of ['goettingen', 'Göttingen', 'GÖTTINGEN', 'GÖ', 'gö', ' gö ']) expect(codes(eingabe), eingabe).toStrictEqual(['GÖ']);
});

test('Suche nach Ort und Kürzel', () => {
  expect(codes('quedlin')).toStrictEqual(['QLB']);
  expect(codes('qlb')).toStrictEqual(['QLB']);
  expect(codes('brake')).toContain('BRA'); // Ort steht nur in der Herleitung
  expect(codes('baden baden')).toContain('BAD');
  expect(codes('zzzz')).toStrictEqual([]);
  expect(codes('  ')).toHaveLength(kuerzel.length);
});

test('nächste Buchstaben: nur die, mit denen ein Kürzel weitergeht', () => {
  expect(naechsteBuchstaben('', kuerzel).has('Q')).toBe(true);
  expect(naechsteBuchstaben('', kuerzel).has('Ä')).toBe(false);
  expect([...naechsteBuchstaben('OS', kuerzel)]).toEqual(['L']);
  expect(naechsteBuchstaben('OSL', kuerzel).size).toBe(0);
});
