import { expect, test } from 'vitest';
import { kreisAn } from '../../../src/lib/domain/ortung.ts';
import { ortung, vektoren, zufallsfolge } from './daten.ts';

type Punkt = { name: string; lat: number; lon: number; ags: string | null; nurMitToleranz?: boolean };
const punkte = vektoren<Punkt[]>('ortung');

test('alle Testpunkte landen im richtigen Kreis', () => {
  for (const p of punkte) expect(kreisAn(p.lat, p.lon, ortung), p.name).toBe(p.ags);
});

test('Löcher zählen und die Toleranz endet bei 1 km', () => {
  // künstlicher Kreis: Quadrat mit Loch, im Loch ein zweiter Kreis
  const q = (w: number, s: number, o: number, n: number) => [w, s, o, s, o, n, w, n];
  const o = { aussen: [[q(100000, 500000, 101000, 501000), q(100400, 500400, 100600, 500600)]], innen: [[q(100400, 500400, 100600, 500600)]] };
  expect(kreisAn(50.05, 10.05, o)).toBe('innen');
  expect(kreisAn(50.02, 10.02, o)).toBe('aussen');
  expect(kreisAn(50.108, 10.05, o)).toBe('aussen'); // rund 890 m nördlich
  expect(kreisAn(50.11, 10.05, o)).toBeNull(); // rund 1.100 m nördlich
});

test('1.000 Bestimmungen in unter 200 ms', () => {
  const zufall = zufallsfolge(11);
  const orte = Array.from({ length: 1000 }, () => [47.3 + zufall() * 7.7, 5.9 + zufall() * 9.1] as const);
  kreisAn(51, 10, ortung); // Rechtecke vorab
  const t = performance.now();
  for (const [lat, lon] of orte) kreisAn(lat, lon, ortung);
  const dauer = performance.now() - t;
  console.log(`1.000 Ortungen: ${dauer.toFixed(1)} ms`);
  expect(dauer).toBeLessThan(200);
});
