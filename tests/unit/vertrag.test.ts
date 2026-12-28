import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Auswertung, Sichtung } from '../../src/lib/domain/typen.ts';
import { SichtungDaten } from '../../src/lib/vertrag.ts';

const vektoren = JSON.parse(readFileSync('docs/testvektoren/auswertung.json', 'utf8')) as { name: string; sichtungen: Sichtung[]; erwartet: Auswertung }[];

test('Sichtungen der Testvektoren erfüllen den Vertrag', () => {
  for (const v of vektoren) for (const s of v.sichtungen) expect(SichtungDaten.safeParse(s).success, `${v.name}: ${s.code}`).toBe(true);
});

test('Vertrag lehnt Unsinn ab', () => {
  const gut = { id: '00000000-0000-4000-8000-000000000001', code: 'QLB', am: Date.UTC(2026, 11, 28), tag: '2026-12-28', ort: null, geloescht: 0 };
  expect(SichtungDaten.safeParse({ ...gut, ort: '05754' }).success).toBe(true);
  expect(SichtungDaten.safeParse(gut).success).toBe(true);
  for (const falsch of [{ code: 'qlb' }, { code: 'QLB1' }, { tag: '2026-02-30' }, { am: 0 }, { geloescht: 2 }, { ort: '52.28,8.05' }, { ort: 'Osnabrück' }, { id: 'x' }]) {
    expect(SichtungDaten.safeParse({ ...gut, ...falsch }).success, JSON.stringify(falsch)).toBe(false);
  }
});
