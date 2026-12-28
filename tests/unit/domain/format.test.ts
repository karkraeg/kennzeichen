import { expect, test } from 'vitest';
import { fahrzeugzahl, lokalerTag, relativeZeit, zahl, zeitpunkt } from '../../../src/lib/domain/format.ts';

// Ortszeit, damit der Test in jeder Zeitzone gilt
const ms = (j: number, m: number, t: number, h = 12, min = 0) => new Date(j, m - 1, t, h, min).getTime();

test('lokaler Tag', () => {
  expect(lokalerTag(ms(2026, 1, 5, 0, 0))).toBe('2026-01-05');
  expect(lokalerTag(ms(2026, 12, 31, 23, 59))).toBe('2026-12-31');
});

test('Zahlen und Fahrzeugzahl', () => {
  expect([0, 999, 1486, 1069200].map(zahl)).toStrictEqual(['0', '999', '1.486', '1.069.200']);
  expect(fahrzeugzahl(26267, 'amtlich')).toBe('26.267');
  expect(fahrzeugzahl(33000, 'geschaetzt')).toBe('rund 33.000');
  expect(fahrzeugzahl(26267, 'annahme')).toBe('rund 26.300');
  expect(fahrzeugzahl(20, 'geschaetzt')).toBe('rund 100');
});

test('relative Zeit', () => {
  const jetzt = ms(2026, 12, 28, 14, 0);
  const vor = (min: number) => relativeZeit(jetzt - min * 60_000, jetzt);
  expect([-5, 0, 1, 2, 59, 60, 150].map(vor)).toStrictEqual(['gerade eben', 'gerade eben', 'vor 1 Minute', 'vor 2 Minuten', 'vor 59 Minuten', 'vor 1 Stunde', 'vor 2 Stunden']);
  expect(relativeZeit(ms(2026, 12, 27, 9), jetzt)).toBe('gestern');
  expect(relativeZeit(ms(2026, 12, 25, 23), jetzt)).toBe('vor 3 Tagen');
});

test('Zeitpunkt einer Sichtung', () => {
  const jetzt = ms(2026, 12, 28, 14, 0);
  expect(zeitpunkt(ms(2026, 12, 28, 9, 5), jetzt)).toBe('Heute, 09:05');
  expect(zeitpunkt(ms(2026, 12, 27, 23, 59), jetzt)).toBe('Gestern, 23:59');
  expect(zeitpunkt(ms(2026, 7, 3, 14, 32), jetzt)).toBe('3. Juli, 14:32');
  expect(zeitpunkt(ms(2025, 3, 1, 8, 0), jetzt)).toBe('1. März 2025, 08:00');
});
