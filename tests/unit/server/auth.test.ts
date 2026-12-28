import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { abgelaufeneLoeschen, kontoPruefen, LAUFZEIT_MS, sitzungAnlegen, sitzungLesen, sitzungLoeschen } from '../../../src/lib/server/auth.ts';
import { oeffnen } from '../../../src/lib/server/db.ts';

const TAG = 24 * 3600_000;

test('Mit konto.mjs angelegtes Konto kann sich anmelden', async () => {
  const ordner = mkdtempSync(join(tmpdir(), 'kz-'));
  try {
    const pfad = join(ordner, 'k.sqlite');
    oeffnen(pfad).close();
    execFileSync('node', ['scripts/konto.mjs', 'anlegen', 'Familie'], { env: { ...process.env, DB_PFAD: pfad, KENNWORT: 'Gehäim-ﬁnden-123' } });
    const db = oeffnen(pfad);
    // NFKC: Die Ligatur ﬁ und "fi" sind dasselbe Kennwort.
    expect(await kontoPruefen(db, 'familie', 'Gehäim-finden-123')).toEqual({ id: 1, name: 'Familie', heimat: '03404' });
    expect(await kontoPruefen(db, 'Familie', 'falsch-falsch')).toBeNull();
    expect(await kontoPruefen(db, 'niemand', 'Gehäim-finden-123')).toBeNull();
    db.close();
  } finally {
    rmSync(ordner, { recursive: true, force: true });
  }
});

function mitKonto() {
  const db = oeffnen(':memory:');
  db.prepare("INSERT INTO konto (name, kennwort, angelegt) VALUES ('test', 'x', 0)").run();
  return db;
}

test('Token steht nirgends im Klartext in der Datenbank', () => {
  const db = mitKonto();
  const token = sitzungAnlegen(db, 1, 1000);
  expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  expect(db.serialize().includes(token)).toBe(false);
  expect(db.serialize().includes(Buffer.from(token, 'base64url'))).toBe(false);
  expect(sitzungLesen(db, token, 2000)?.konto.name).toBe('test');
  expect(sitzungLesen(db, 'anderes', 2000)).toBeNull();
});

test('Verlängern höchstens einmal täglich, Ablauf, Löschen', () => {
  const db = mitKonto();
  const token = sitzungAnlegen(db, 1, 0);
  const ablauf = () => db.prepare('SELECT ablauf FROM sitzung').pluck().get();
  expect(sitzungLesen(db, token, TAG - 1)?.verlaengert).toBe(false);
  expect(ablauf()).toBe(LAUFZEIT_MS);
  expect(sitzungLesen(db, token, TAG)?.verlaengert).toBe(true);
  expect(sitzungLesen(db, token, TAG + 1)?.verlaengert).toBe(false);
  expect(ablauf()).toBe(TAG + LAUFZEIT_MS);
  expect(sitzungLesen(db, token, TAG + LAUFZEIT_MS)).toBeNull();
  expect(abgelaufeneLoeschen(db, TAG + LAUFZEIT_MS - 1)).toBe(0);
  expect(abgelaufeneLoeschen(db, TAG + LAUFZEIT_MS)).toBe(1);

  const zweites = sitzungAnlegen(db, 1, 0);
  sitzungLoeschen(db, zweites);
  expect(sitzungLesen(db, zweites, 1)).toBeNull();
});
