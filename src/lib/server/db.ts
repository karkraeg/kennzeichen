import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const dateien = import.meta.glob('/migrations/*.sql', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
let verbindung: Database.Database | undefined;

export function oeffnen(pfad: string): Database.Database {
  if (pfad !== ':memory:') mkdirSync(dirname(pfad), { recursive: true });
  const d = new Database(pfad);
  d.pragma('journal_mode = WAL');
  d.pragma('foreign_keys = ON');
  d.pragma('busy_timeout = 5000');
  d.exec('CREATE TABLE IF NOT EXISTS migration (name TEXT PRIMARY KEY, am INTEGER NOT NULL) STRICT');
  const fertig = new Set(d.prepare('SELECT name FROM migration').pluck().all() as string[]);
  for (const name of Object.keys(dateien).sort()) {
    if (fertig.has(name)) continue;
    d.transaction(() => {
      d.exec(dateien[name]!);
      d.prepare('INSERT INTO migration VALUES (?, ?)').run(name, Date.now());
    })();
  }
  return d;
}

/** Eine Verbindung je Prozess. Erst beim ersten Zugriff öffnen, damit der Build keine Datenbank anlegt. */
export const db = () => (verbindung ??= oeffnen(process.env.DB_PFAD ?? 'var/kennzeichen.sqlite'));
