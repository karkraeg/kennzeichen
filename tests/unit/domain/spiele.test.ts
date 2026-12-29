import { expect, test } from 'vitest';
import { ganz, vergroessern, verschieben, viewBox, Z_MAX } from '../../../src/lib/domain/ausschnitt.ts';
import { abstandKm, ortsauswahl } from '../../../src/lib/domain/spiele.ts';
import { stammdaten } from './daten.ts';

const mass = { breite: 400, hoehe: 500 };

test('Vergrößern hält den Punkt fest und bleibt auf der Karte', () => {
  expect(viewBox(ganz(mass), mass)).toBe('0 0 400 500');
  const a = vergroessern(ganz(mass), 2, { x: 100, y: 125 }, mass);
  expect(viewBox(a, mass)).toBe('50 62.5 200 250');
  expect(viewBox(verschieben(a, -999, 999, mass), mass)).toBe('0 250 200 250');
  expect(vergroessern(a, 100, a, mass).z).toBe(Z_MAX);
  expect(vergroessern(a, 0.01, a, mass)).toStrictEqual(ganz(mass));
});

test('vier verschiedene Orte, der richtige ist dabei', () => {
  for (const code of ['OS', 'B', 'QLB', 'HH']) {
    const richtig = stammdaten.kuerzel.find((k) => k.code === code)!;
    const orte = ortsauswahl(code, stammdaten.kuerzel, Math.random);
    expect(new Set(orte).size).toBe(4);
    expect(orte).toContain(richtig.name);
  }
});

test('Entfernung auf der Karte', () => {
  const ort = (name: string) => stammdaten.kreise.find((k) => k.name === name)!;
  const km = abstandKm(ort('Flensburg'), [ort('München'), ort('Berlin')]);
  // Flensburg–Berlin sind rund 390 km Luftlinie
  expect(km).toBeGreaterThan(350);
  expect(km).toBeLessThan(430);
  expect(abstandKm(ort('Berlin'), [ort('Berlin')])).toBe(0);
});
