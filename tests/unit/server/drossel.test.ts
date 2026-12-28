import { expect, test } from 'vitest';
import { Drossel } from '../../../src/lib/server/drossel.ts';

const MIN = 60_000;

test('Zehn Versuche, der elfte wartet, nach 15 Minuten wieder frei', () => {
  const d = new Drossel();
  for (let i = 0; i < 10; i++) expect(d.versuchen(['a'], i * 1000)).toBe(0);
  expect(d.versuchen(['a'], 10_000)).toBe(890);
  expect(d.versuchen(['a'], 15 * MIN - 1)).toBe(1);
  expect(d.versuchen(['a'], 15 * MIN)).toBe(0);
});

test('Adresse und Name sperren jeweils für sich, eine Abweisung bucht nichts', () => {
  const d = new Drossel(2);
  d.versuchen(['adresse:1', 'name:x'], 0);
  d.versuchen(['adresse:1', 'name:y'], 0);
  expect(d.versuchen(['adresse:1', 'name:z'], 0)).toBeGreaterThan(0);
  d.versuchen(['adresse:2', 'name:z'], 0);
  expect(d.versuchen(['adresse:3', 'name:z'], 0)).toBe(0);
});

test('Erfolg wird nicht mitgezählt', () => {
  const d = new Drossel(1);
  for (let i = 0; i < 5; i++) {
    expect(d.versuchen(['a'], i)).toBe(0);
    d.zuruecknehmen(['a'], i);
  }
  expect(d.groesse).toBe(0);
});

test('Höchstens die Obergrenze an Einträgen, die ältesten fallen heraus', () => {
  const d = new Drossel(10, 15 * MIN, 10_000);
  for (let i = 0; i < 10_050; i++) d.versuchen([`n${i}`], i);
  expect(d.groesse).toBe(10_000);
});
