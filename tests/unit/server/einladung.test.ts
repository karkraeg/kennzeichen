import { expect, test } from 'vitest';
import { andereAbmelden, EINLADUNG_MS, einladungAnlegen, einladungEinloesen, sitzungAnlegen, sitzungLesen } from '../../../src/lib/server/auth.ts';
import { oeffnen } from '../../../src/lib/server/db.ts';
import { einladungsAdresse, einladungsToken } from '../../../src/lib/client/einladung.ts';

function mitKonten() {
  const db = oeffnen(':memory:');
  db.prepare("INSERT INTO konto (name, kennwort, angelegt) VALUES ('a1', 'x', 0), ('b2', 'x', 0)").run();
  return db;
}

test('Einladung gilt einmal, befristet, und nur die neueste', () => {
  const db = mitKonten();
  const alt = einladungAnlegen(db, 1, 0);
  const neu = einladungAnlegen(db, 1, 0);
  expect(einladungEinloesen(db, alt, 1)).toBeNull();
  expect(einladungEinloesen(db, neu, 1)?.name).toBe('a1');
  expect(einladungEinloesen(db, neu, 1)).toBeNull();
  expect(einladungEinloesen(db, einladungAnlegen(db, 1, 0), EINLADUNG_MS)).toBeNull();
});

test('Andere Handys abmelden trifft nur das eigene Konto', () => {
  const db = mitKonten();
  const ich = sitzungAnlegen(db, 1, 0);
  const gast = sitzungAnlegen(db, 1, 0);
  const fremd = sitzungAnlegen(db, 2, 0);
  const offen = einladungAnlegen(db, 1, 0);
  expect(andereAbmelden(db, 1, ich)).toBe(1);
  expect(sitzungLesen(db, ich, 1)).not.toBeNull();
  expect(sitzungLesen(db, gast, 1)).toBeNull();
  expect(sitzungLesen(db, fremd, 1)).not.toBeNull();
  expect(einladungEinloesen(db, offen, 1)).toBeNull();
});

test('Nur Einladungen dieser App werden gelesen', () => {
  const token = 'a'.repeat(43);
  expect(einladungsToken(einladungsAdresse('https://kz.example', token), 'https://kz.example')).toBe(token);
  expect(einladungsToken(`https://boese.example/einladung#${token}`, 'https://kz.example')).toBeNull();
});
