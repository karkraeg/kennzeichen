import { expect, test } from 'vitest';
import { ortRichtig } from '../../../src/lib/domain/raten.ts';
import { kuerzel, stammdaten } from './daten.ts';

const namen = (code: string) => {
  const k = kuerzel.find((x) => x.code === code)!;
  return [k.name, k.herleitung, ...k.kreise.map((ags) => stammdaten.kreise.find((x) => x.ags === ags)!.name)];
};

test.each([
  ['OS', 'Osnabrück'], ['OS', ' osnabrueck '], ['OS', 'Landkreis Osnabrück'], ['OS', 'Osnabrük'],
  ['F', 'Frankfurt'], ['F', 'Frankfurt am Main'], ['QLB', 'Quedlinburg'], ['QLB', 'Harz'],
  ['SU', 'Rhein-Sieg'], ['SU', 'Siegburg'], ['PAF', 'Pfaffenhofen'], ['KÖZ', 'Bad Kötzting'], ['KÖZ', 'Cham']
])('%s: „%s“ ist richtig', (code, tipp) => expect(ortRichtig(tipp, namen(code))).toBe(true));

test.each([['OS', 'Oldenburg'], ['OS', 'Os'], ['F', 'Fürth'], ['M', 'Mainz'], ['QLB', ''], ['QLB', 'Kreis'], ['HH', 'Hanau']])(
  '%s: „%s“ ist falsch',
  (code, tipp) => expect(ortRichtig(tipp, namen(code))).toBe(false)
);

test('jeder Name eines Kennzeichens gilt für sich selbst', () => {
  expect(kuerzel.filter((k) => !ortRichtig(k.name, namen(k.code))).map((k) => k.code)).toEqual([]);
});
