// Konten verwalten. Es gibt bewusst keine Registrierung in der App.
//   node scripts/konto.mjs anlegen <name>     Kennwort wird abgefragt oder kommt aus KENNWORT
//   node scripts/konto.mjs kennwort <name>    neues Kennwort, meldet alle Geräte ab
//   node scripts/konto.mjs heimat <name> <ags>  Heimatkreis, z. B. 03404 für Osnabrück (Stadt)
//   node scripts/konto.mjs liste
import Database from 'better-sqlite3';
import { randomBytes, scryptSync } from 'node:crypto';
import { createInterface } from 'node:readline/promises';

const [, , befehl, name, wert] = process.argv;
const db = new Database(process.env.DB_PFAD ?? 'var/kennzeichen.sqlite', { fileMustExist: true });
db.pragma('foreign_keys = ON');

/** Format muss zu src/lib/server/auth.ts passen (docs/08-sicherheit.md). */
function hash(kennwort) {
  const N = 2 ** 15, r = 8, p = 1, salz = randomBytes(16);
  const h = scryptSync(kennwort.normalize('NFKC'), salz, 32, { N, r, p, maxmem: 64 * 1024 * 1024 });
  return ['scrypt', N, r, p, salz.toString('base64url'), h.toString('base64url')].join('$');
}
async function kennwort() {
  let k = process.env.KENNWORT;
  if (!k) { const rl = createInterface({ input: process.stdin, output: process.stdout }); k = await rl.question('Kennwort (wird angezeigt): '); rl.close(); }
  if (k.length < 10) throw new Error('Mindestens 10 Zeichen');
  return k;
}

if (befehl === 'liste') {
  console.table(db.prepare(`SELECT k.name, (SELECT count(*) FROM sichtung s WHERE s.konto_id = k.id AND s.geloescht = 0) AS sichtungen,
    (SELECT count(*) FROM sitzung z WHERE z.konto_id = k.id) AS geraete FROM konto k ORDER BY k.name`).all());
} else if (befehl === 'anlegen' && name) {
  db.prepare('INSERT INTO konto (name, kennwort, angelegt) VALUES (?, ?, ?)').run(name, hash(await kennwort()), Date.now());
  console.log(`Konto ${name} angelegt`);
} else if (befehl === 'kennwort' && name) {
  const h = hash(await kennwort());
  const n = db.transaction(() => {
    const r = db.prepare('UPDATE konto SET kennwort = ? WHERE name = ?').run(h, name);
    db.prepare('DELETE FROM sitzung WHERE konto_id = (SELECT id FROM konto WHERE name = ?)').run(name);
    db.prepare('DELETE FROM einladung WHERE konto_id = (SELECT id FROM konto WHERE name = ?)').run(name);
    return r.changes;
  })();
  console.log(n ? 'Kennwort geändert, alle Geräte abgemeldet' : 'Konto nicht gefunden');
} else if (befehl === 'heimat' && name && /^\d{5}$/.test(wert ?? '')) {
  console.log(db.prepare('UPDATE konto SET heimat = ? WHERE name = ?').run(wert, name).changes ? 'Heimatkreis gesetzt' : 'Konto nicht gefunden');
} else {
  console.error('Aufruf: konto.mjs anlegen|kennwort <name> | heimat <name> <ags> | liste');
  process.exitCode = 1;
}
