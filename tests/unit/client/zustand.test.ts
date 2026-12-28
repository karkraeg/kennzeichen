import { openDB } from 'idb';
import { expect, test, vi } from 'vitest';
import { datenbankName } from '../../../src/lib/client/speicher.ts';
import { zufallsfolge } from '../domain/daten.ts';
import { bis, geraet, TestServer, START } from './helfer.ts';

const GUETERSLOH = [51.907, 8.378] as const;

test('eintragen liegt auch ohne Netz sofort in IndexedDB und liefert den Treffer', async () => {
  const g = geraet(new TestServer());
  g.leitung.offline = true;
  await g.zustand.start();
  const t = await g.zustand.eintragen('qlb');

  const db = await openDB(datenbankName(1, g.praefix));
  expect(await db.getAll('sichtungen')).toEqual([{ ...t.sichtung, offen: 1 }]);
  db.close();
  expect(t.sichtung).toMatchObject({ code: 'QLB', am: START, tag: '2026-12-28', ort: null });
  expect(t.punkte).toBe(t.nachher.punkte);
  expect(t.punkte).toBeGreaterThan(1);
  expect(t.vorher.gesammelt).toBe(0);
  expect(t.neueErfolge.map((e) => e.id)).toContain('erster-fund');
  expect(g.zustand.offen).toBe(1);
  expect(g.zustand.letzte.map((s) => s.code)).toEqual(['QLB']);

  // zweite Sichtung am selben Tag: kein Punkt, kein Erfolg
  const zweite = await g.zustand.eintragen('QLB');
  expect(zweite.punkte).toBe(0);
  expect(zweite.neueErfolge).toEqual([]);
  await expect(g.zustand.eintragen('X')).rejects.toThrow();
});

test('Jeder Erfolg wird je Gerät nur einmal gezeigt', async () => {
  const g = geraet(new TestServer());
  await g.zustand.start();
  const t = await g.zustand.eintragen('QLB');
  await g.zustand.loeschen(t.sichtung.id);
  expect(g.zustand.auswertung!.gesammelt).toBe(0);
  expect((await g.zustand.eintragen('QLB')).neueErfolge).toEqual([]);
});

test('Auslöser: 2 s nach dem Eintrag, online, sichtbar, alle 5 Minuten', async () => {
  const server = new TestServer();
  const g = geraet(server);
  await g.zustand.start();
  await bis(() => g.zustand.letzterSync !== null);

  await g.zustand.eintragen('F');
  g.uhr.vor(1999);
  expect(server.daten().sichtungen).toHaveLength(0);
  g.uhr.vor(1);
  await bis(() => g.zustand.offen === 0);
  expect(server.daten().sichtungen).toHaveLength(1);

  for (const ausloesen of [
    () => g.fenster.dispatchEvent(new Event('online')),
    () => g.dokument.dispatchEvent(new Event('visibilitychange')),
    () => g.uhr.vor(5 * 60_000)
  ]) {
    const vorher = server.anfragen.filter((a) => a.pfad === '/api/sync').length;
    ausloesen();
    await bis(() => server.anfragen.filter((a) => a.pfad === '/api/sync').length > vorher);
  }
  await g.zustand.beenden();
});

test('Netzfehler: erneut nach 5 s, 30 s, 2 min, dann erst beim nächsten Auslöser', async () => {
  const server = new TestServer();
  const g = geraet(server);
  g.leitung.offline = true;
  const versuche = () => server.anfragen.filter((a) => a.pfad === '/api/ich').length;
  await g.zustand.start();
  await bis(() => g.zustand.wartetAufNetz);
  for (const [n, ms] of [[2, 5_000], [3, 30_000], [4, 120_000]] as const) {
    g.uhr.vor(ms - 1);
    expect(versuche()).toBe(n - 1);
    g.uhr.vor(1);
    await bis(() => versuche() === n);
    await new Promise((f) => setTimeout(f, 10));
  }
  g.uhr.vor(140_000 - 1); // bis kurz vor den 5-Minuten-Takt
  await new Promise((f) => setTimeout(f, 10));
  expect(versuche()).toBe(4);
  await g.zustand.beenden();
});

test('401 lässt alle Daten stehen; nach der Anmeldung wird übertragen', async () => {
  const server = new TestServer();
  const g = geraet(server);
  server.abgemeldet = true;
  await g.zustand.start();
  await g.zustand.eintragen('F');
  await g.zustand.abgleichen();
  expect(g.zustand.anmeldungNoetig).toBe(true);
  expect(g.zustand.offen).toBe(1);
  expect(g.zustand.letzte).toHaveLength(1);
  expect(g.zustand.konto?.id).toBe(1);

  expect(await g.zustand.anmelden('familie', 'falsch')).toMatchObject({ ok: false, fehler: 'falsche_anmeldung' });
  expect(await g.zustand.anmelden('familie', 'richtig')).toEqual({ ok: true });
  await bis(() => g.zustand.offen === 0);
  expect(g.zustand.anmeldungNoetig).toBe(false);
  expect(server.daten().sichtungen).toHaveLength(1);
});

test('Anderes Konto: eigene Datenbank, nichts wandert ins fremde Konto', async () => {
  const server = new TestServer();
  const g = geraet(server);
  server.abgemeldet = true;
  await g.zustand.start();
  await g.zustand.eintragen('F');
  await g.zustand.anmelden('andere', 'richtig');
  expect(g.zustand.konto?.name).toBe('andere');
  expect(g.zustand.letzte).toEqual([]);
  await g.zustand.eintragen('HH');
  await g.zustand.abgleichen();
  expect(server.daten(2).sichtungen.map((s) => s.code)).toEqual(['HH']);
  expect(server.daten(1).sichtungen).toEqual([]);
  await g.zustand.anmelden('familie', 'richtig');
  await bis(() => g.zustand.offen === 0 && g.zustand.letzte.length === 1);
  expect(server.daten(1).sichtungen.map((s) => s.code)).toEqual(['F']);
});

test('Fremdes Cookie: nichts wird übertragen, solange das Konto nicht passt', async () => {
  const server = new TestServer();
  const g = geraet(server);
  g.leitung.sitzung = 2;
  await g.zustand.start();
  await g.zustand.eintragen('F');
  await g.zustand.abgleichen();
  expect(g.zustand.anmeldungNoetig).toBe(true);
  expect(g.zustand.offen).toBe(1);
  expect(server.daten(2).sichtungen).toEqual([]);
});

test('Abmelden entfernt Konto und Datenbank, auch ohne Netz', async () => {
  const server = new TestServer();
  const g = geraet(server);
  await g.zustand.start();
  await g.zustand.eintragen('F');
  g.leitung.offline = true;
  await g.zustand.abmelden();
  expect(g.zustand.konto).toBeNull();
  expect(g.ablage.werte.has('konto')).toBe(false);
  expect(g.zustand.letzte).toEqual([]);
  expect((await indexedDB.databases()).map((d) => d.name)).not.toContain(datenbankName(1, g.praefix));
});

test('Löschen während eines laufenden Sync geht nicht verloren', async () => {
  const server = new TestServer();
  const g = geraet(server);
  await g.zustand.start();
  await g.zustand.abgleichen();
  const f = await g.zustand.eintragen('F');
  const satz = await g.zustand.satzBehalten('F', '  Frosch ');
  expect(satz.text).toBe('Frosch');
  let einmal = true;
  g.leitung.unterwegs = async () => {
    if (!einmal) return;
    einmal = false;
    await g.zustand.loeschen(f.sichtung.id);
    await g.zustand.satzLoeschen(satz.id);
  };
  await g.zustand.abgleichen();
  await bis(() => g.zustand.offen === 0);
  expect(server.daten().sichtungen[0]).toMatchObject({ geloescht: 1 });
  expect(server.daten().saetze[0]).toMatchObject({ geloescht: 1 });
  expect(g.zustand.letzte).toEqual([]);
  expect(g.zustand.saetze).toEqual([]);
});

test('Abbruch beim Einarbeiten ändert nichts, auch nicht rev', async () => {
  const server = new TestServer();
  const g = geraet(server);
  await g.zustand.start();
  await g.zustand.abgleichen();
  await g.zustand.eintragen('F');
  const db = await openDB(datenbankName(1, g.praefix));
  const rev = await db.get('meta', 'rev');
  // Ein zweiter Datensatz der Antwort lässt sich nicht speichern.
  const put = IDBObjectStore.prototype.put;
  const spion = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...a) {
    if (this.name === 'meta') throw new DOMException('voll', 'QuotaExceededError');
    return put.apply(this, a);
  });
  await g.zustand.abgleichen();
  spion.mockRestore();
  expect((await db.getAll('sichtungen'))[0]).toMatchObject({ offen: 1 });
  expect(await db.get('meta', 'rev')).toEqual(rev);
  db.close();
  await g.zustand.abgleichen();
  expect(g.zustand.offen).toBe(0);
  expect(server.daten().sichtungen).toHaveLength(1);
});

test('Zwei Tabs starten nie gleichzeitig einen Sync', async () => {
  const server = new TestServer();
  const warteschlange = geraet(server).umgebung.sperre; // eine gemeinsame Sperre wie Web Locks
  const a = geraet(server, { sperre: warteschlange, praefix: 'tabs' });
  const b = geraet(server, { sperre: warteschlange, praefix: 'tabs', ablage: a.ablage });
  let gleichzeitig = 0;
  let hoechstens = 0;
  for (const g of [a, b]) {
    const netz = g.umgebung.netz;
    g.umgebung.netz = async (p, i) => {
      if (!p.startsWith('/api/')) return netz(p, i);
      hoechstens = Math.max(hoechstens, ++gleichzeitig);
      await new Promise((f) => setTimeout(f, 5));
      try {
        return await netz(p, i);
      } finally {
        gleichzeitig--;
      }
    };
  }
  await Promise.all([a.zustand.start(), b.zustand.start()]);
  await a.zustand.eintragen('F');
  await b.zustand.eintragen('HH');
  await Promise.all([a.zustand.abgleichen(), b.zustand.abgleichen(), a.zustand.abgleichen()]);
  expect(hoechstens).toBe(1);
  expect(server.daten().sichtungen).toHaveLength(2);
  await Promise.all([a.zustand.beenden(), b.zustand.beenden()]);
});

test('Fundort: eingetragen wird sofort, auch wenn die Ortung nie antwortet', async () => {
  const g = geraet(new TestServer());
  await g.zustand.start();
  expect(g.zustand.fundort).toBe('aus');
  const ab0 = g.zustand.eingabeseite();
  expect(g.pos.wachen.size).toBe(0);
  ab0();

  expect(await g.zustand.fundortSchalten(true)).toBe(true);
  expect(g.pos.wachen.size).toBe(0); // erst mit sichtbarer Eingabeseite
  const ab = g.zustand.eingabeseite();
  expect(g.pos.wachen.size).toBe(1);
  expect(g.zustand.fundort).toBe('sucht');
  expect((await g.zustand.eintragen('F')).sichtung.ort).toBeNull();
  ab();
  expect(g.pos.wachen.size).toBe(0);
});

test('Fundort: Alter, Genauigkeit, Auslassen, Verbergen, Verweigern', async () => {
  const server = new TestServer();
  const g = geraet(server);
  await g.zustand.start();
  await g.zustand.fundortSchalten(true);
  let ab = g.zustand.eingabeseite();
  g.pos.melden(...GUETERSLOH, 100, g.uhr.zeit);
  await bis(() => g.zustand.fundort === '05754');
  expect((await g.zustand.eintragen('F')).sichtung.ort).toBe('05754');

  g.zustand.fundortAuslassen(true);
  expect(g.zustand.fundort).toBe('ohne');
  expect((await g.zustand.eintragen('F')).sichtung.ort).toBeNull();
  ab();
  ab = g.zustand.eingabeseite(); // Verlassen hebt das Kreuz auf und verwirft die Position
  expect(g.zustand.fundort).toBe('sucht');

  g.pos.melden(...GUETERSLOH, 5001, g.uhr.zeit);
  expect(g.zustand.fundort).toBe('sucht');
  g.pos.melden(...GUETERSLOH, 5000, g.uhr.zeit);
  expect(g.zustand.fundort).toBe('05754');
  g.uhr.vor(120_000);
  expect((await g.zustand.eintragen('F')).sichtung.ort).toBe('05754');
  g.uhr.vor(1);
  expect(g.zustand.fundort).toBe('sucht');
  expect((await g.zustand.eintragen('F')).sichtung.ort).toBeNull();

  g.dokument.visibilityState = 'hidden';
  g.dokument.dispatchEvent(new Event('visibilitychange'));
  expect(g.pos.wachen.size).toBe(0);
  g.dokument.visibilityState = 'visible';
  g.dokument.dispatchEvent(new Event('visibilitychange'));
  expect(g.pos.wachen.size).toBe(1);

  g.pos.fehlschlag(1);
  expect(g.zustand.fundort).toBe('verweigert');
  expect(g.pos.wachen.size).toBe(0);
  ab();

  await g.zustand.fundortSchalten(false);
  g.pos.verweigert = true;
  expect(await g.zustand.fundortSchalten(true)).toBe(false);
  expect(g.zustand.fundort).toBe('aus');
  expect(g.ablage.werte.has('fundort')).toBe(false);
});

test('Koordinaten stehen weder in IndexedDB noch in localStorage, Anfragen oder Konsole', async () => {
  const ausgaben: unknown[] = [];
  const spione = (['log', 'info', 'warn', 'error', 'debug'] as const).map((art) => vi.spyOn(console, art).mockImplementation((...a) => void ausgaben.push(a)));
  const server = new TestServer();
  const g = geraet(server);
  await g.zustand.start();
  await g.zustand.fundortSchalten(true);
  g.zustand.eingabeseite();
  g.pos.melden(51.907123, 8.378456, 123.5, g.uhr.zeit);
  await bis(() => g.zustand.fundort === '05754');
  await g.zustand.eintragen('F');
  await g.zustand.abgleichen();
  const db = await openDB(datenbankName(1, g.praefix));
  const alles = JSON.stringify([await db.getAll('sichtungen'), await db.getAll('meta'), [...g.ablage.werte], server.anfragen.filter((a) => a.pfad.startsWith('/api/')), ausgaben]);
  db.close();
  spione.forEach((s) => s.mockRestore());
  expect(alles).toContain('05754');
  for (const teil of ['51.9', '8.378', '123.5', 'latitude']) expect(alles).not.toContain(teil);
});

test('Alle Fundorte löschen wirkt auf Server und zweitem Gerät', async () => {
  const server = new TestServer();
  const a = geraet(server);
  const b = geraet(server);
  await a.zustand.start();
  await a.zustand.fundortSchalten(true);
  a.zustand.eingabeseite();
  a.pos.melden(...GUETERSLOH, 100, a.uhr.zeit);
  await bis(() => a.zustand.fundort === '05754');
  await a.zustand.eintragen('F');
  await a.zustand.abgleichen();
  await b.zustand.start();
  await b.zustand.abgleichen();
  expect(b.zustand.letzte[0]?.ort).toBe('05754');
  await a.zustand.alleFundorteLoeschen();
  await a.zustand.abgleichen();
  await b.zustand.abgleichen();
  expect(server.daten().sichtungen[0]?.ort).toBeNull();
  expect(b.zustand.letzte[0]?.ort).toBeNull();
});

test.each([1, 2, 3, 4, 5, 6])('Zufallstest %i: zwei Geräte und der Server sind am Ende gleich', async (saat) => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  const zufall = zufallsfolge(saat);
  const waehlen = <T>(l: readonly T[]) => l[Math.floor(zufall() * l.length)];
  const server = new TestServer();
  const beide = [geraet(server), geraet(server)];
  for (const g of beide) {
    await g.zustand.start();
    await g.zustand.fundortSchalten(true);
    g.zustand.eingabeseite();
    g.leitung.stoerung = () => (zufall() < 0.2 ? 'anfrage' : zufall() < 0.25 ? 'antwort' : null);
  }
  const eingetragen: string[] = [];
  const geloescht = new Set<string>();
  for (let schritt = 0; schritt < 150; schritt++) {
    const g = waehlen(beide)!;
    const z = g.zustand;
    const w = zufall();
    g.uhr.zeit += 1000;
    if (w < 0.35) {
      if (zufall() < 0.6) g.pos.melden(...GUETERSLOH, 100, g.uhr.zeit);
      eingetragen.push((await z.eintragen(waehlen(['F', 'HH', 'QLB', 'M', 'OS'])!)).sichtung.id);
    } else if (w < 0.48 && z.letzte.length) {
      const id = waehlen(z.letzte)!.id;
      geloescht.add(id);
      await z.loeschen(id);
    } else if (w < 0.52) await z.alleFundorteLoeschen();
    else if (w < 0.58) await z.satzBehalten('F', `Satz ${schritt}`);
    else if (w < 0.62 && z.saetze.length) await z.satzLoeschen(waehlen(z.saetze)!.id);
    else if (w < 0.7) void z.abgleichen(); // läuft nebenher, während weiter geändert wird
    else await z.abgleichen();
  }
  for (const g of beide) g.leitung.stoerung = () => null;
  for (const g of [...beide, ...beide]) await g.zustand.abgleichen();

  const nachId = (l: readonly object[]) =>
    (l as { id: string }[]).map((x) => ({ ...x, offen: undefined })).sort((a, b) => a.id.localeCompare(b.id));
  const soll = server.daten();
  expect(soll.sichtungen.map((s) => s.id).sort()).toEqual([...eingetragen].sort());
  expect(new Set(soll.sichtungen.filter((s) => s.geloescht).map((s) => s.id))).toEqual(geloescht);
  for (const g of beide) {
    const db = await openDB(datenbankName(1, g.praefix));
    const sichtungen = await db.getAll('sichtungen');
    const saetze = await db.getAll('saetze');
    db.close();
    expect([...sichtungen, ...saetze].filter((x) => x.offen)).toEqual([]);
    expect(nachId(sichtungen)).toEqual(nachId(soll.sichtungen));
    expect(nachId(saetze)).toEqual(nachId(soll.saetze));
    expect(g.zustand.offen).toBe(0);
    await g.zustand.beenden();
  }
});

test('Mehr als 500 offene Einträge und mehr als eine Seite Antwort', async () => {
  const server = new TestServer();
  const a = geraet(server);
  a.leitung.offline = true;
  await a.zustand.start();
  await fuellen(a.praefix, 1203);
  a.leitung.offline = false;
  await a.zustand.abgleichen();
  expect(a.zustand.offen).toBe(0);
  expect(server.daten().sichtungen).toHaveLength(1203);
  const b = geraet(server);
  await b.zustand.start();
  await b.zustand.abgleichen();
  expect(b.zustand.letzte).toHaveLength(1203);
}, 30_000);

async function fuellen(praefix: string, n: number) {
  const db = await openDB(datenbankName(1, praefix));
  const tx = db.transaction('sichtungen', 'readwrite');
  const codes = ['F', 'HH', 'QLB', 'M', 'OS', 'B', 'K', 'MEL'];
  for (let i = 0; i < n; i++) {
    void tx.store.put({ id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, code: codes[i % codes.length], am: START - i * 60_000, tag: '2026-12-01', ort: null, geloescht: 0, offen: 1 });
  }
  await tx.done;
  db.close();
}

test('Eintrag bei 10.000 Sichtungen unter 100 ms', async () => {
  const g = geraet(new TestServer());
  g.leitung.offline = true;
  await g.zustand.start();
  await fuellen(g.praefix, 10_000);
  g.dokument.dispatchEvent(new Event('visibilitychange'));
  await bis(() => g.zustand.letzte.length === 10_000);
  await new Promise((f) => setTimeout(f, 500));
  const zeiten: number[] = [];
  for (let i = 0; i < 7; i++) {
    const start = performance.now();
    await g.zustand.eintragen('F');
    zeiten.push(performance.now() - start);
  }
  console.log('eintragen bei 10.000 in ms:', zeiten.map(Math.round).join(', '));
  expect(zeiten.sort((a, b) => a - b)[3]).toBeLessThan(100);
  await g.zustand.beenden();
}, 60_000);
