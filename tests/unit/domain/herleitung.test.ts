import { expect, test } from 'vitest';
import { hervorheben } from '../../../src/lib/domain/herleitung.ts';
import { kuerzel } from './daten.ts';

const stark = (code: string) => {
  const k = kuerzel.find((x) => x.code === code)!;
  return hervorheben(k.name, k.herleitung, k.code)?.filter((a) => a.stark).map((a) => a.text).join('') ?? null;
};

test('QLB, OS, BSB und MEL', () => {
  expect(hervorheben('Quedlinburg', 'QuedLinBurg')).toStrictEqual([
    { text: 'Q', stark: true }, { text: 'ued', stark: false }, { text: 'l', stark: true },
    { text: 'in', stark: false }, { text: 'b', stark: true }, { text: 'urg', stark: false }
  ]);
  expect(['QLB', 'OS', 'BSB', 'MEL'].map(stark)).toStrictEqual(['Qlb', 'Os', 'Bsb', 'Mel']);
});

test('zusätzliche Großbuchstaben der Herleitung werden mit Kürzel übergangen', () => {
  expect(['GOA', 'BAD', 'SUL'].map(stark)).toStrictEqual(['Goa', 'Bad', 'Sul']);
});

test('andere Trennzeichen zählen als gleich, Fehlendes ergibt null', () => {
  expect(stark('EE')).toBe('EE');
  expect(stark('HH')).toBeNull(); // „Hansestadt Hamburg“ steckt nicht in „Hamburg“
  expect(hervorheben('München', '')).toBeNull();
});

test('läuft über alle 717 Kürzel, die Abschnitte ergeben wieder den Namen', () => {
  expect(kuerzel).toHaveLength(717);
  for (const k of kuerzel) {
    const a = hervorheben(k.name, k.herleitung, k.code);
    if (a) expect(a.map((x) => x.text).join(''), k.code).toBe(k.name);
  }
});
