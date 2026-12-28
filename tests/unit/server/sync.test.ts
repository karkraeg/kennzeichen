import type Database from 'better-sqlite3';
import { beforeEach, describe, expect, test } from 'vitest';
import { oeffnen } from '../../../src/lib/server/db.ts';
import { exportieren, synchronisieren, type Antwort } from '../../../src/lib/server/sync.ts';
import { SyncAntwort } from '../../../src/lib/vertrag.ts';

const JETZT = Date.UTC(2026, 11, 28, 12);
let db: Database.Database;

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sichtung = (n: number, mehr: object = {}) =>
  ({ id: uuid(n), code: 'QLB', am: JETZT - 1000, tag: '2026-12-28', ort: '05754' as string | null, geloescht: 0, ...mehr });
const satz = (n: number, mehr: object = {}) =>
  ({ id: uuid(n), code: 'QLB', text: 'Quer liegende Birnen', am: JETZT - 1000, geloescht: 0, ...mehr });
const sync = (konto: number, sichtungen: unknown[] = [], saetze: unknown[] = [], seit = 0) =>
  synchronisieren(db, konto, { seit, sichtungen, saetze }, JETZT);
const kontoRev = (id: number) => db.prepare('SELECT rev FROM konto WHERE id = ?').pluck().get(id);

beforeEach(() => {
  db = oeffnen(':memory:');
  const neu = db.prepare("INSERT INTO konto (name, kennwort, angelegt) VALUES (?, 'x', 0)");
  neu.run('eins');
  neu.run('zwei');
});

test('Antwort entspricht dem Vertrag', () => {
  const a = sync(1, [sichtung(1)], [satz(2)]);
  expect(SyncAntwort.parse(a)).toEqual(a);
  expect(a).toMatchObject({ rev: 2, mehr: false, abgelehnt: [] });
});

test('Wiederholte Anfrage ändert nichts und erhöht rev nicht', () => {
  const a = sync(1, [sichtung(1)], [satz(2)]);
  const vorher = exportieren(db, 1);
  expect(sync(1, [sichtung(1)], [satz(2)])).toEqual(a);
  expect(sync(1, [sichtung(1)], [satz(2)], a.rev)).toEqual({ rev: 2, sichtungen: [], saetze: [], mehr: false, abgelehnt: [] });
  expect(kontoRev(1)).toBe(2);
  expect(exportieren(db, 1)).toEqual(vorher);
});

describe('Änderungen an bekannten Datensätzen', () => {
  test('geloescht und ort gehen nur in eine Richtung, je mit neuer rev', () => {
    sync(1, [sichtung(1)], [satz(2)]);
    expect(sync(1, [sichtung(1, { geloescht: 1 })], [satz(2, { geloescht: 1 })], 2).rev).toBe(4);
    expect(sync(1, [sichtung(1)], [satz(2)], 4).rev).toBe(4);
    expect(sync(1, [sichtung(1, { ort: null })], [], 4).sichtungen).toEqual([sichtung(1, { ort: null, geloescht: 1 })]);
    sync(1, [sichtung(1, { ort: '03404' })]);
    expect(exportieren(db, 1)).toEqual({ sichtungen: [sichtung(1, { ort: null, geloescht: 1 })], saetze: [satz(2, { geloescht: 1 })] });
    expect(kontoRev(1)).toBe(5);
  });

  test('ein Ort lässt sich nicht nachträglich setzen oder ändern, andere Felder nie', () => {
    sync(1, [sichtung(1, { ort: null }), sichtung(2)], [satz(3)]);
    const anders = { code: 'F', am: JETZT - 5, tag: '2026-01-01' };
    sync(1, [sichtung(1, { ...anders, ort: '05754' }), sichtung(2, { ...anders, ort: '03404' })], [satz(3, { code: 'F', text: 'Anders', am: JETZT - 5 })]);
    expect(exportieren(db, 1)).toEqual({ sichtungen: [sichtung(1, { ort: null }), sichtung(2)], saetze: [satz(3)] });
    expect(kontoRev(1)).toBe(3);
  });
});

test('Zwei Konten mit gleicher UUID bleiben getrennt', () => {
  sync(1, [sichtung(1)], [satz(2)]);
  expect(sync(2)).toMatchObject({ rev: 0, sichtungen: [], saetze: [] });
  sync(2, [sichtung(1, { code: 'F', geloescht: 1, ort: null })], [satz(2, { text: 'Fremd', geloescht: 1 })]);
  expect(exportieren(db, 1)).toEqual({ sichtungen: [sichtung(1)], saetze: [satz(2)] });
  expect(exportieren(db, 2).sichtungen).toEqual([sichtung(1, { code: 'F', geloescht: 1, ort: null })]);
  expect([kontoRev(1), kontoRev(2)]).toEqual([2, 2]);
});

test('2.500 gemischte Datensätze kommen über mehr vollständig und ohne Dubletten an', () => {
  for (let start = 0; start < 2500; start += 500) {
    const n = Array.from({ length: 500 }, (_, i) => start + i);
    sync(1, n.filter((i) => i % 3).map((i) => sichtung(i)), n.filter((i) => !(i % 3)).map((i) => satz(i)));
  }
  const ids: string[] = [];
  const seiten: Antwort[] = [];
  let seit = 0;
  do {
    const a = sync(1, [], [], seit);
    seiten.push(a);
    ids.push(...a.sichtungen.map((s) => s.id), ...a.saetze.map((s) => s.id));
    seit = a.rev;
  } while (seiten.at(-1)!.mehr);
  expect(seiten.map((a) => a.sichtungen.length + a.saetze.length)).toEqual([1000, 1000, 500]);
  expect(seiten.every((a) => a.sichtungen.length > 0 && a.saetze.length > 0)).toBe(true);
  expect(ids).toHaveLength(2500);
  expect(new Set(ids).size).toBe(2500);
  expect(seit).toBe(2500);
});

test('Ein ungültiger unter 100 gültigen: 100 gespeichert, 1 abgelehnt', () => {
  const alle = Array.from({ length: 100 }, (_, i) => sichtung(i));
  alle.splice(50, 0, sichtung(999, { code: 'qlb' }));
  const a = sync(1, alle);
  expect(a.sichtungen).toHaveLength(100);
  expect(a.abgelehnt).toEqual([{ id: uuid(999), grund: 'ungueltig' }]);
});

test.each([
  ['UUID', { id: 'abc' }],
  ['Kürzel', { code: 'ABCD' }],
  ['Datum', { tag: '2026-02-30' }],
  ['vor 2020', { am: Date.UTC(2019, 11, 31) }],
  ['mehr als 24 h voraus', { am: JETZT + 24 * 3600_000 + 1 }],
  ['Ort', { ort: '52.27,8.04' }],
  ['geloescht', { geloescht: 2 }]
])('Ungültige Sichtung: %s', (_, mehr) => {
  const a = sync(1, [sichtung(1, mehr)]);
  expect(a.abgelehnt).toHaveLength(1);
  expect(a.sichtungen).toHaveLength(0);
});

test('Ungültige Sätze und Unsinn brechen den Lauf nicht ab', () => {
  const a = sync(1, [null, 7, sichtung(1)], [satz(2, { text: '   ' }), satz(3, { text: 'x'.repeat(201) }), satz(4, { text: '\0ab' }), satz(5, { text: 'x'.repeat(200) })]);
  expect(a.abgelehnt.map((x) => x.id)).toEqual(['', '', uuid(2), uuid(3), uuid(4)]);
  expect(a.rev).toBe(2);
});
