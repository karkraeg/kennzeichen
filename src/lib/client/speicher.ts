// IndexedDB je Konto (docs/02-datenmodell.md). Jede Änderung läuft in genau einer Transaktion.
import { deleteDB, openDB, type IDBPDatabase, type IDBPTransaction } from 'idb';
import type { Satz, Sichtung } from '#lib/domain/typen.ts';

export type LokaleSichtung = Sichtung & { offen: 0 | 1 };
export type LokalerSatz = Satz & { offen: 0 | 1 };
export type Gesendet = { sichtungen: Sichtung[]; saetze: Satz[] };
export type Empfangen = Gesendet & { rev: number; abgelehnt: { id: string; grund: string }[] };
export type Bestand = {
  sichtungen: LokaleSichtung[];
  saetze: LokalerSatz[];
  rev: number;
  letzterSync: number | null;
  gefeiert: string[];
};

type Schema = {
  sichtungen: { key: string; value: LokaleSichtung; indexes: { offen: number } };
  saetze: { key: string; value: LokalerSatz; indexes: { offen: number } };
  meta: { key: string; value: { schluessel: string; wert: unknown } };
};
type Laeden = 'sichtungen' | 'saetze' | 'meta';
type Schreibend = IDBPTransaction<Schema, Laeden[], 'readwrite'>;

export const datenbankName = (kontoId: number, praefix = 'kennzeichen') => `${praefix}-${kontoId}`;

const sichtung = ({ id, code, am, tag, ort, geloescht }: Sichtung): Sichtung => ({ id, code, am, tag, ort, geloescht });
const satz = ({ id, code, text, am, geloescht }: Satz): Satz => ({ id, code, text, am, geloescht });

export class Speicher {
  #verbindung: Promise<IDBPDatabase<Schema>> | undefined;
  #zu = false;
  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  #db(): Promise<IDBPDatabase<Schema>> {
    if (this.#zu) return Promise.reject(new Error('Speicher ist geschlossen'));
    if (this.#verbindung) return this.#verbindung;
    const vergessen = () => {
      if (this.#verbindung === neu) this.#verbindung = undefined;
    };
    const neu: Promise<IDBPDatabase<Schema>> = openDB<Schema>(this.name, 1, {
      upgrade(db) {
        db.createObjectStore('sichtungen', { keyPath: 'id' }).createIndex('offen', 'offen');
        db.createObjectStore('saetze', { keyPath: 'id' }).createIndex('offen', 'offen');
        db.createObjectStore('meta', { keyPath: 'schluessel' });
      },
      // Ein anderer Tab löscht die Datenbank (Abmelden): Platz machen und nicht wieder anlegen.
      blocking: () => void this.schliessen(),
      // Der Browser hat die Verbindung gekappt: beim nächsten Zugriff neu öffnen.
      terminated: vergessen
    });
    neu.catch(vergessen);
    return (this.#verbindung = neu);
  }

  /** Alles oder nichts: Jeder Fehler bricht die Transaktion ab. In `arbeit` nur auf IndexedDB warten. */
  async #schreiben<T>(arbeit: (tx: Schreibend) => Promise<T>): Promise<T> {
    const db = await this.#db();
    const tx = db.transaction(['sichtungen', 'saetze', 'meta'], 'readwrite', { durability: 'strict' });
    try {
      const ergebnis = await arbeit(tx);
      await tx.done;
      return ergebnis;
    } catch (fehler) {
      tx.done.catch(() => {});
      try {
        tx.abort();
      } catch {
        // schon beendet
      }
      throw fehler;
    }
  }

  async lesen(): Promise<Bestand> {
    const db = await this.#db();
    const tx = db.transaction(['sichtungen', 'saetze', 'meta']);
    const meta = tx.objectStore('meta');
    const [sichtungen, saetze, rev, letzterSync, gefeiert] = await Promise.all([
      tx.objectStore('sichtungen').getAll(),
      tx.objectStore('saetze').getAll(),
      meta.get('rev'),
      meta.get('letzterSync'),
      meta.get('gefeiert'),
      tx.done
    ]);
    return {
      sichtungen,
      saetze,
      rev: (rev?.wert as number | undefined) ?? 0,
      letzterSync: (letzterSync?.wert as number | undefined) ?? null,
      gefeiert: (gefeiert?.wert as string[] | undefined) ?? []
    };
  }

  async revLesen(): Promise<number> {
    const db = await this.#db();
    return ((await db.get('meta', 'rev'))?.wert as number | undefined) ?? 0;
  }

  /** Höchstens `max` unbestätigte Datensätze, ohne das Feld `offen`. */
  async offene(max: number): Promise<Gesendet> {
    const db = await this.#db();
    const s = await db.getAllFromIndex('sichtungen', 'offen', 1, max);
    const t = s.length < max ? await db.getAllFromIndex('saetze', 'offen', 1, max - s.length) : [];
    return { sichtungen: s.map(sichtung), saetze: t.map(satz) };
  }

  sichtungAnlegen(neu: LokaleSichtung): Promise<void> {
    return this.#schreiben(async (tx) => void (await tx.objectStore('sichtungen').add(neu)));
  }

  satzAnlegen(neu: LokalerSatz): Promise<void> {
    return this.#schreiben(async (tx) => void (await tx.objectStore('saetze').add(neu)));
  }

  sichtungLoeschen(id: string): Promise<void> {
    return this.#schreiben(async (tx) => {
      const laden = tx.objectStore('sichtungen');
      const alt = await laden.get(id);
      if (alt && !alt.geloescht) await laden.put({ ...alt, geloescht: 1, offen: 1 });
    });
  }

  satzLoeschen(id: string): Promise<void> {
    return this.#schreiben(async (tx) => {
      const laden = tx.objectStore('saetze');
      const alt = await laden.get(id);
      if (alt && !alt.geloescht) await laden.put({ ...alt, geloescht: 1, offen: 1 });
    });
  }

  orteLoeschen(): Promise<void> {
    return this.#schreiben(async (tx) => {
      const laden = tx.objectStore('sichtungen');
      for (const s of await laden.getAll()) if (s.ort !== null) await laden.put({ ...s, ort: null, offen: 1 });
    });
  }

  gefeiertErgaenzen(ids: string[]): Promise<void> {
    return this.#schreiben(async (tx) => {
      const meta = tx.objectStore('meta');
      const alt = ((await meta.get('gefeiert'))?.wert as string[] | undefined) ?? [];
      await meta.put({ schluessel: 'gefeiert', wert: [...new Set([...alt, ...ids])] });
    });
  }

  /**
   * Arbeitet eine Antwort samt `rev` in einer Transaktion ein. Vereinigung nach `id`, `geloescht` 1 und `ort` null
   * gewinnen immer. Gelesen wird der Stand von jetzt, nicht der beim Senden: Was seither gelöscht wurde, bleibt offen.
   */
  einarbeiten(gesendet: Gesendet, antwort: Empfangen, jetzt: number): Promise<void> {
    const abgelehnt = new Set(antwort.abgelehnt.map((a) => a.id));
    return this.#schreiben(async (tx) => {
      const sichtungen = tx.objectStore('sichtungen');
      for (const neu of antwort.sichtungen) {
        const alt = await sichtungen.get(neu.id);
        const geloescht = alt?.geloescht || neu.geloescht;
        const ort = alt && alt.ort === null ? null : neu.ort;
        const offen = geloescht === neu.geloescht && ort === neu.ort ? 0 : 1;
        await sichtungen.put({ ...sichtung(neu), geloescht, ort, offen });
      }
      // Gesendetes gilt als bestätigt, auch wenn es nicht (mehr) in der Antwort steht, sofern es gleich blieb.
      for (const s of gesendet.sichtungen) {
        const alt = await sichtungen.get(s.id);
        if (alt?.offen && (abgelehnt.has(s.id) || (alt.geloescht === s.geloescht && alt.ort === s.ort)))
          await sichtungen.put({ ...alt, offen: 0 });
      }

      const saetze = tx.objectStore('saetze');
      for (const neu of antwort.saetze) {
        const alt = await saetze.get(neu.id);
        const geloescht = alt?.geloescht || neu.geloescht;
        await saetze.put({ ...satz(neu), geloescht, offen: geloescht === neu.geloescht ? 0 : 1 });
      }
      for (const s of gesendet.saetze) {
        const alt = await saetze.get(s.id);
        if (alt?.offen && (abgelehnt.has(s.id) || alt.geloescht === s.geloescht)) await saetze.put({ ...alt, offen: 0 });
      }

      const meta = tx.objectStore('meta');
      await meta.put({ schluessel: 'rev', wert: antwort.rev });
      await meta.put({ schluessel: 'letzterSync', wert: jetzt });
    });
  }

  async schliessen(): Promise<void> {
    this.#zu = true;
    const alt = this.#verbindung;
    this.#verbindung = undefined;
    (await alt?.catch(() => undefined))?.close();
  }

  /** Entfernt die Datenbank des Kontos. Wartet nicht darauf, dass andere Tabs sie freigeben. */
  async verwerfen(): Promise<void> {
    await this.schliessen();
    await new Promise<void>((fertig, fehler) => {
      deleteDB(this.name, { blocked: () => fertig() }).then(fertig, fehler);
    });
  }
}
