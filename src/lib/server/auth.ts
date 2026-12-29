// Anmeldung und Sitzungen, ohne HTTP (docs/08-sicherheit.md). Die Uhr kommt immer als Argument.
import type Database from 'better-sqlite3';
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

export type Konto = { id: number; name: string; heimat: string };

const TAG_MS = 24 * 60 * 60 * 1000;
export const LAUFZEIT_MS = 180 * TAG_MS;
export const EINLADUNG_MS = 10 * 60 * 1000;

// Fester Schein-Hash mit denselben Kosten wie echte: Ein unbekannter Name dauert so lange wie ein falsches Kennwort.
const SCHEIN_HASH = `scrypt$32768$8$1$${'A'.repeat(22)}$${'A'.repeat(43)}`;

/** Format wie in scripts/konto.mjs: scrypt$N$r$p$salz$hash in base64url. */
export function kennwortPruefen(kennwort: string, gespeichert: string): Promise<boolean> {
  const [art, N, r, p, salz, hash] = gespeichert.split('$');
  if (art !== 'scrypt' || !salz || !hash) return Promise.resolve(false);
  const soll = Buffer.from(hash, 'base64url');
  const optionen = { N: Number(N), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 };
  return new Promise((fertig, fehler) => {
    scrypt(kennwort.normalize('NFKC'), Buffer.from(salz, 'base64url'), soll.length, optionen, (e, ist) =>
      e ? fehler(e) : fertig(timingSafeEqual(ist, soll))
    );
  });
}

/** Das Konto zu Name und Kennwort, sonst null. Groß- und Kleinschreibung des Namens ist egal. */
export async function kontoPruefen(db: Database.Database, name: string, kennwort: string): Promise<Konto | null> {
  const zeile = db.prepare('SELECT id, name, heimat, kennwort FROM konto WHERE name = ?').get(name) as
    | (Konto & { kennwort: string })
    | undefined;
  const passt = await kennwortPruefen(kennwort, zeile?.kennwort ?? SCHEIN_HASH);
  return zeile && passt ? { id: zeile.id, name: zeile.name, heimat: zeile.heimat } : null;
}

export function kontoLesen(db: Database.Database, id: number): Konto | null {
  return (db.prepare('SELECT id, name, heimat FROM konto WHERE id = ?').get(id) as Konto | undefined) ?? null;
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Liefert das Token für das Cookie. In der Datenbank steht nur sein SHA-256. */
export function sitzungAnlegen(db: Database.Database, kontoId: number, jetzt: number): string {
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT INTO sitzung (token_hash, konto_id, angelegt, gesehen, ablauf) VALUES (?, ?, ?, ?, ?)')
    .run(tokenHash(token), kontoId, jetzt, jetzt, jetzt + LAUFZEIT_MS);
  return token;
}

/** `verlaengert` heißt: Die Laufzeit wurde gerade erneuert, das Cookie muss neu gesetzt werden. */
export function sitzungLesen(db: Database.Database, token: string, jetzt: number): { konto: Konto; verlaengert: boolean } | null {
  const hash = tokenHash(token);
  const zeile = db
    .prepare(`SELECT k.id, k.name, k.heimat, s.gesehen FROM sitzung s JOIN konto k ON k.id = s.konto_id
      WHERE s.token_hash = ? AND s.ablauf > ?`)
    .get(hash, jetzt) as (Konto & { gesehen: number }) | undefined;
  if (!zeile) return null;
  const verlaengert = jetzt - zeile.gesehen >= TAG_MS;
  if (verlaengert) db.prepare('UPDATE sitzung SET gesehen = ?, ablauf = ? WHERE token_hash = ?').run(jetzt, jetzt + LAUFZEIT_MS, hash);
  return { konto: { id: zeile.id, name: zeile.name, heimat: zeile.heimat }, verlaengert };
}

export function sitzungLoeschen(db: Database.Database, token: string): void {
  db.prepare('DELETE FROM sitzung WHERE token_hash = ?').run(tokenHash(token));
}

export function abgelaufeneLoeschen(db: Database.Database, jetzt: number): number {
  return db.prepare('DELETE FROM sitzung WHERE ablauf <= ?').run(jetzt).changes;
}

/** Ein Token für den QR-Code: Wer es einlöst, ist im Konto angemeldet. Gilt einmal; eine neue ersetzt die alte. */
export function einladungAnlegen(db: Database.Database, kontoId: number, jetzt: number): string {
  const token = randomBytes(32).toString('base64url');
  db.prepare('DELETE FROM einladung WHERE konto_id = ? OR ablauf <= ?').run(kontoId, jetzt);
  db.prepare('INSERT INTO einladung (token_hash, konto_id, ablauf) VALUES (?, ?, ?)').run(tokenHash(token), kontoId, jetzt + EINLADUNG_MS);
  return token;
}

export function einladungEinloesen(db: Database.Database, token: string, jetzt: number): Konto | null {
  // Löschen und Lesen in einem Schritt: Zwei gleichzeitige Anfragen bekommen nur eine Anmeldung.
  const zeile = db.prepare('DELETE FROM einladung WHERE token_hash = ? AND ablauf > ? RETURNING konto_id').get(tokenHash(token), jetzt) as
    | { konto_id: number }
    | undefined;
  return zeile ? kontoLesen(db, zeile.konto_id) : null;
}

/** Meldet alle Geräte des Kontos außer dem mit diesem Token ab, auch offene Einladungen verfallen. */
export function andereAbmelden(db: Database.Database, kontoId: number, token: string): number {
  db.prepare('DELETE FROM einladung WHERE konto_id = ?').run(kontoId);
  return db.prepare('DELETE FROM sitzung WHERE konto_id = ? AND token_hash <> ?').run(kontoId, tokenHash(token)).changes;
}
