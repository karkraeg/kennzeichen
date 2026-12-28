// Abgleich eines Kontos mit einem Gerät als reine Datenbankfunktion (docs/05-api-sync.md).
// Jede Abfrage ist über `kontoId` beschränkt, die immer aus der Sitzung stammt.
import type Database from 'better-sqlite3';
import type { z } from 'zod';
import type { Satz, Sichtung } from '#lib/domain/typen.ts';
import { SatzDaten, SichtungDaten, SYNC_SEITE, type SyncAnfrage } from '#lib/vertrag.ts';

export type Anfrage = z.infer<typeof SyncAnfrage>;
export type Antwort = {
  rev: number;
  sichtungen: Sichtung[];
  saetze: Satz[];
  mehr: boolean;
  abgelehnt: { id: string; grund: string }[];
};

const VORLAUF_MS = 24 * 60 * 60 * 1000;

export function synchronisieren(db: Database.Database, kontoId: number, anfrage: Anfrage, jetzt: number): Antwort {
  const abgelehnt: Antwort['abgelehnt'] = [];

  function gueltige<T extends { am: number }>(roh: unknown[], schema: z.ZodType<T>): T[] {
    return roh.flatMap((datensatz) => {
      const p = schema.safeParse(datensatz);
      if (p.success && p.data.am <= jetzt + VORLAUF_MS) return [p.data];
      const id = (datensatz as { id?: unknown } | null)?.id;
      abgelehnt.push({ id: typeof id === 'string' ? id.slice(0, 100) : '', grund: 'ungueltig' });
      return [];
    });
  }

  const sichtungen = gueltige(anfrage.sichtungen, SichtungDaten);
  // Ein Nullzeichen ließe SQLite den Text als leer zählen; der CHECK würde dann den ganzen Lauf abbrechen.
  const saetze = gueltige(anfrage.saetze, SatzDaten.refine((s) => !s.text.includes('\0')));

  return db.transaction((): Antwort => {
    const stand = db.prepare('SELECT rev FROM konto WHERE id = ?').pluck().get(kontoId) as number;
    let rev = stand;

    const sichtungNeu = db.prepare(`INSERT INTO sichtung (konto_id, id, code, am, tag, ort, geloescht, rev)
      VALUES (@konto, @id, @code, @am, @tag, @ort, @geloescht, @rev) ON CONFLICT (konto_id, id) DO NOTHING`);
    // Nur die zwei erlaubten Änderungen, beide ohne Rückweg.
    const sichtungAendern = db.prepare(`UPDATE sichtung SET geloescht = max(geloescht, @geloescht),
        ort = CASE WHEN @ort IS NULL THEN NULL ELSE ort END, rev = @rev
      WHERE konto_id = @konto AND id = @id AND (geloescht < @geloescht OR (ort IS NOT NULL AND @ort IS NULL))`);
    for (const s of sichtungen) {
      const werte = { ...s, konto: kontoId, rev: rev + 1 };
      if (sichtungNeu.run(werte).changes || sichtungAendern.run(werte).changes) rev++;
    }

    const satzNeu = db.prepare(`INSERT INTO satz (konto_id, id, code, text, am, geloescht, rev)
      VALUES (@konto, @id, @code, @text, @am, @geloescht, @rev) ON CONFLICT (konto_id, id) DO NOTHING`);
    const satzAendern = db.prepare(`UPDATE satz SET geloescht = 1, rev = @rev
      WHERE konto_id = @konto AND id = @id AND geloescht < @geloescht`);
    for (const s of saetze) {
      const werte = { ...s, konto: kontoId, rev: rev + 1 };
      if (satzNeu.run(werte).changes || satzAendern.run(werte).changes) rev++;
    }

    if (rev !== stand) db.prepare('UPDATE konto SET rev = ? WHERE id = ?').run(rev, kontoId);

    // Beide Tabellen teilen sich die Zählung des Kontos, daher ist der Schnitt nach `rev` eindeutig.
    const zeilen = db
      .prepare(`SELECT 0 AS satz, id, code, am, tag, ort, NULL AS text, geloescht, rev FROM sichtung WHERE konto_id = @konto AND rev > @seit
        UNION ALL
        SELECT 1, id, code, am, NULL, NULL, text, geloescht, rev FROM satz WHERE konto_id = @konto AND rev > @seit
        ORDER BY rev LIMIT @grenze`)
      .all({ konto: kontoId, seit: anfrage.seit, grenze: SYNC_SEITE + 1 }) as (Sichtung & { satz: 0 | 1; text: string; rev: number })[];
    const seite = zeilen.slice(0, SYNC_SEITE);

    return {
      rev: seite.at(-1)?.rev ?? rev,
      sichtungen: seite.filter((z) => !z.satz).map(({ id, code, am, tag, ort, geloescht }) => ({ id, code, am, tag, ort, geloescht })),
      saetze: seite.filter((z) => z.satz).map(({ id, code, text, am, geloescht }) => ({ id, code, text, am, geloescht })),
      mehr: zeilen.length > SYNC_SEITE,
      abgelehnt
    };
  }).immediate();
}

/** Alle Datensätze des Kontos, auch die als gelöscht markierten. */
export function exportieren(db: Database.Database, kontoId: number): { sichtungen: Sichtung[]; saetze: Satz[] } {
  return db.transaction(() => ({
    sichtungen: db.prepare('SELECT id, code, am, tag, ort, geloescht FROM sichtung WHERE konto_id = ? ORDER BY am, id').all(kontoId) as Sichtung[],
    saetze: db.prepare('SELECT id, code, text, am, geloescht FROM satz WHERE konto_id = ? ORDER BY am, id').all(kontoId) as Satz[]
  }))();
}
