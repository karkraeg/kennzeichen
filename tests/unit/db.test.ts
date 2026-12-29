import { expect, test } from 'vitest';
import { oeffnen } from '../../src/lib/server/db.ts';

test('Migrationen laufen und sind wiederholbar', () => {
  const d = oeffnen(':memory:');
  expect(d.prepare("SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name IN ('konto','sitzung','sichtung','satz')").pluck().get()).toBe(4);
  expect(d.prepare('SELECT count(*) FROM migration').pluck().get()).toBe(2);
});

test('Sichtung verlangt gültigen Tag und bekanntes Konto', () => {
  const d = oeffnen(':memory:');
  const neu = d.prepare('INSERT INTO sichtung VALUES (?, ?, ?, ?, ?, ?, 0, 1)');
  const id = '00000000-0000-4000-8000-000000000001';
  expect(() => neu.run(1, id, 'QLB', 0, '2026-12-28', null)).toThrow(/FOREIGN KEY/);
  d.prepare("INSERT INTO konto (name, kennwort, angelegt) VALUES ('test', 'x', 0)").run();
  expect(() => neu.run(1, id, 'QLB', 0, 'heute', null)).toThrow(/CHECK/);
  expect(() => neu.run(1, id, 'QLB', 0, '2026-12-28', '52.2789,8.0431')).toThrow(/CHECK/);
  neu.run(1, id, 'QLB', 0, '2026-12-28', '05754');
  expect(d.prepare('SELECT count(*) FROM sichtung').pluck().get()).toBe(1);
});
