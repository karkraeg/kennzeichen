// Globaler Zustand. Die Seiten lesen nur hier und ändern nur über diese Funktionen.
// Reihenfolge immer: erst IndexedDB, dann Anzeige, dann Übertragung.
import { auswerten, indexieren } from '#lib/domain/auswertung.ts';
import { erfolgFinden, type ErfolgEintrag } from '#lib/domain/erfolge.ts';
import type { Auswertung, Stammdaten } from '#lib/domain/typen.ts';
import { Konto, SatzDaten } from '#lib/vertrag.ts';
import { Fundort, type FundortStand, type PositionsQuelle } from './fundort.ts';
import { datenbankName, Speicher, type LokaleSichtung, type LokalerSatz } from './speicher.ts';
import { stammdatenQuelle, quelle as standardQuelle } from './stammdaten.ts';
import { echteUhr, SyncDienst, webSperre, ZEITLIMIT_MS, type Ergebnis, type Netz, type Sperre, type Uhr } from './sync.ts';

export type { LokaleSichtung, LokalerSatz, FundortStand };
export type Kontodaten = { id: number; name: string; heimat: string };

export type Treffer = {
  sichtung: LokaleSichtung;
  vorher: Auswertung;
  nachher: Auswertung;
  /** gewonnene Punkte, 0 heißt „Heute schon gezählt“ */
  punkte: number;
  /** auf diesem Gerät noch nie gezeigte Erfolge, die dieser Eintrag freischaltet */
  neueErfolge: ErfolgEintrag[];
};

export type Anmeldeergebnis =
  | { ok: true }
  | { ok: false; fehler: 'falsche_anmeldung' | 'zu_viele_versuche' | 'netz'; text: string };

/** Alles, was von außen kommt, damit der Zustand ohne Browser testbar ist. */
export type Umgebung = {
  netz: Netz;
  uhr: Uhr;
  sperre: Sperre;
  ablage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  position?: PositionsQuelle;
  /** `online`, `storage` */
  fenster?: EventTarget;
  /** `visibilitychange` */
  dokument?: EventTarget & { visibilityState: string };
  uuid?: () => string;
  dbPraefix?: string;
};

const ABGLEICH_MS = 5 * 60_000;
const neuesteZuerst = (a: { am: number; id: string }, b: { am: number; id: string }) => b.am - a.am || (a.id < b.id ? 1 : -1);

export function lokalerTag(ms: number): string {
  const d = new Date(ms);
  const zwei = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}

export class Zustand {
  #konto = $state.raw<Kontodaten | null>(null);
  #bereit = $state.raw(false);
  #fehler = $state.raw<'daten' | 'speicher' | null>(null);
  #stammdaten = $state.raw<Stammdaten | null>(null);
  #auswertung = $state.raw<Auswertung | null>(null);
  #letzte = $state.raw<readonly LokaleSichtung[]>([]);
  #saetze = $state.raw<readonly LokalerSatz[]>([]);
  #offen = $state.raw(0);
  #letzterSync = $state.raw<number | null>(null);
  #anmeldungNoetig = $state.raw(false);
  #wartetAufNetz = $state.raw(false);
  #fundortStand = $state.raw<FundortStand>('aus');

  #umgebungHolen: () => Umgebung;
  #umgebung: Umgebung | undefined;
  #quelle: ReturnType<typeof stammdatenQuelle> | undefined;
  #fundortDienst: Fundort | undefined;
  #speicher: Speicher | null = null;
  #dienst: SyncDienst | null = null;
  #start: Promise<void> | null = null;
  #alleSichtungen: LokaleSichtung[] = [];
  #alleSaetze: LokalerSatz[] = [];
  #gefeiert = new Set<string>();
  #ende: Promise<unknown> = Promise.resolve();
  #abmelder: (() => void)[] = [];
  #gesichert = false;

  constructor(umgebung: () => Umgebung, quelle?: ReturnType<typeof stammdatenQuelle>) {
    this.#umgebungHolen = umgebung;
    this.#quelle = quelle;
  }

  /** Bekanntes Konto, auch ohne Netz. `null`: Anmeldung nötig. */
  get konto() { return this.#konto; }
  /** Stammdaten und Gerätespeicher sind geladen. */
  get bereit() { return this.#bereit; }
  get fehler() { return this.#fehler; }
  get stammdaten() { return this.#stammdaten; }
  get auswertung() { return this.#auswertung; }
  /** Alle nicht gelöschten Sichtungen bekannter Kürzel, neueste zuerst. */
  get letzte() { return this.#letzte; }
  /** Alle nicht gelöschten Sätze, neueste zuerst. */
  get saetze() { return this.#saetze; }
  /** Datensätze (auch Löschungen), die der Server noch nicht bestätigt hat. */
  get offen() { return this.#offen; }
  get letzterSync() { return this.#letzterSync; }
  get anmeldungNoetig() { return this.#anmeldungNoetig; }
  /** Der letzte Versuch scheiterte am Netz oder Server. */
  get wartetAufNetz() { return this.#wartetAufNetz; }
  get fundort() { return this.#fundortStand; }

  get #u(): Umgebung {
    return (this.#umgebung ??= this.#umgebungHolen());
  }

  get #daten() {
    return (this.#quelle ??= stammdatenQuelle(this.#u.netz));
  }

  get #ort(): Fundort {
    if (this.#fundortDienst) return this.#fundortDienst;
    const f = new Fundort({
      quelle: this.#u.position,
      uhr: this.#u.uhr,
      ortung: () => this.#daten.ortung(),
      beiAenderung: (stand) => (this.#fundortStand = stand)
    });
    this.#fundortDienst = f;
    if (this.#u.ablage.getItem('fundort') === 'an') f.setzen(true);
    return f;
  }

  #kontoLesen(): Kontodaten | null {
    try {
      return Konto.parse(JSON.parse(this.#u.ablage.getItem('konto') ?? 'null'));
    } catch {
      return null;
    }
  }

  /** Mehrfach aufrufbar. `konto` steht schon beim Rückkehren des Aufrufs fest, der Rest nach dem Auflösen. */
  start(): Promise<void> {
    if (this.#start) return this.#start;
    this.#konto = this.#kontoLesen();
    this.#fehler = null;
    void this.#ort;
    this.#ausloeserAnmelden();
    const lauf = this.#laden();
    this.#start = lauf;
    // Nach einem Fehler darf „Nochmal versuchen“ von vorn beginnen.
    void lauf.then(() => {
      if (this.#fehler) this.#start = null;
    });
    return lauf;
  }

  async #laden(): Promise<void> {
    try {
      this.#stammdaten = await this.#daten.laden();
    } catch {
      this.#fehler = 'daten';
      return;
    }
    try {
      await this.#nacheinander(() => this.#kontoOeffnen());
    } catch {
      this.#fehler = 'speicher';
      return;
    }
    this.#bereit = true;
    void this.#dienst?.anstossen();
  }

  /** Alle Änderungen am Zustand laufen nacheinander, damit ein Neuladen keinen Eintrag überschreibt. */
  #nacheinander<T>(arbeit: () => Promise<T>): Promise<T> {
    const lauf = this.#ende.then(arbeit);
    this.#ende = lauf.catch(() => {});
    return lauf;
  }

  async #kontoOeffnen(): Promise<void> {
    this.#dienst?.beenden();
    this.#dienst = null;
    await this.#speicher?.schliessen();
    this.#speicher = null;
    this.#konto = this.#kontoLesen();
    this.#anmeldungNoetig = false;
    this.#wartetAufNetz = false;
    const konto = this.#konto;
    if (!konto) {
      this.#uebernehmen([], []);
      this.#gefeiert = new Set();
      this.#letzterSync = null;
      return;
    }
    const speicher = new Speicher(datenbankName(konto.id, this.#u.dbPraefix));
    this.#speicher = speicher;
    await this.#neuLesen();
    this.#dienst = new SyncDienst({
      speicher,
      netz: this.#u.netz,
      uhr: this.#u.uhr,
      sperre: this.#u.sperre,
      kontoId: konto.id,
      gueltig: () => this.#kontoLesen()?.id === konto.id,
      danach: (ergebnis) => this.#nachSync(ergebnis, speicher)
    });
  }

  async #neuLesen(): Promise<void> {
    if (!this.#speicher) return;
    const b = await this.#speicher.lesen();
    this.#gefeiert = new Set(b.gefeiert);
    this.#letzterSync = b.letzterSync;
    this.#uebernehmen(b.sichtungen.sort(neuesteZuerst), b.saetze.sort(neuesteZuerst));
  }

  /** Berechnet alles Angezeigte neu. `sichtungen` und `saetze` sind nach `neuesteZuerst` geordnet. */
  #uebernehmen(sichtungen: LokaleSichtung[], saetze: LokalerSatz[]): void {
    this.#alleSichtungen = sichtungen;
    this.#alleSaetze = saetze;
    const sd = this.#stammdaten;
    const bekannt = sd ? indexieren(sd).kuerzel : null;
    this.#letzte = sichtungen.filter((s) => !s.geloescht && bekannt?.has(s.code));
    this.#saetze = saetze.filter((s) => !s.geloescht);
    this.#offen = sichtungen.filter((s) => s.offen).length + saetze.filter((s) => s.offen).length;
    this.#auswertung = sd && this.#konto ? auswerten(sichtungen, sd, this.#konto.heimat, this.#u.uhr.jetzt()) : null;
  }

  async #nachSync(ergebnis: Ergebnis, speicher: Speicher): Promise<void> {
    await this.#nacheinander(async () => {
      if (speicher !== this.#speicher || ergebnis === 'veraltet') return;
      this.#anmeldungNoetig = ergebnis === 'anmeldung';
      this.#wartetAufNetz = ergebnis === 'netzfehler';
      await this.#neuLesen();
    });
  }

  #ausloeserAnmelden(): void {
    if (this.#abmelder.length) return;
    const { fenster, dokument, uhr } = this.#u;
    const hoeren = (ziel: EventTarget | undefined, art: string, fn: (e: Event) => void) => {
      ziel?.addEventListener(art, fn);
      this.#abmelder.push(() => ziel?.removeEventListener(art, fn));
    };
    const sichtbar = () => !dokument || dokument.visibilityState === 'visible';
    const abgleichen = () => {
      // Ein anderer Tab kann inzwischen eingetragen haben, und „neu“ hängt an der Uhrzeit.
      void this.#nacheinander(() => this.#neuLesen()).catch(() => {});
      void this.#dienst?.anstossen();
    };
    hoeren(fenster, 'online', () => void this.#dienst?.anstossen());
    hoeren(fenster, 'storage', (e) => {
      const key = (e as StorageEvent).key;
      if (key !== null && key !== 'konto') return;
      if (this.#kontoLesen()?.id !== this.#konto?.id) void this.#wechseln();
    });
    hoeren(dokument, 'visibilitychange', () => {
      this.#ort.sichtbar(sichtbar());
      if (sichtbar()) abgleichen();
    });
    let abbrechen = () => {};
    const takt = () => {
      abbrechen = uhr.nach(ABGLEICH_MS, () => {
        if (sichtbar()) abgleichen();
        takt();
      });
    };
    takt();
    this.#abmelder.push(() => abbrechen());
  }

  async #wechseln(): Promise<void> {
    await this.#nacheinander(() => this.#kontoOeffnen());
    void this.#dienst?.anstossen();
  }

  /** Überträgt jetzt. Die Oberfläche muss nie darauf warten. */
  async abgleichen(): Promise<void> {
    await this.#dienst?.anstossen();
  }

  /** Meldet Auslöser und Zeitgeber ab (Tests). */
  async beenden(): Promise<void> {
    this.#dienst?.beenden();
    for (const ab of this.#abmelder.splice(0)) ab();
    await this.#ende;
    await this.#speicher?.schliessen();
  }

  async #angemeldet(): Promise<{ speicher: Speicher; stammdaten: Stammdaten }> {
    await this.start();
    if (this.#konto && this.#kontoLesen()?.id !== this.#konto.id) await this.#wechseln();
    if (!this.#speicher || !this.#stammdaten) throw new Error('Nicht angemeldet oder nicht geladen');
    return { speicher: this.#speicher, stammdaten: this.#stammdaten };
  }

  /** Nach dem Auflösen liegt der Eintrag in IndexedDB. Netz und Ortung werden nicht abgewartet. */
  async eintragen(code: string): Promise<Treffer> {
    const { stammdaten } = await this.#angemeldet();
    const kuerzel = code.normalize('NFC').trim().toUpperCase();
    if (!indexieren(stammdaten).kuerzel.has(kuerzel)) throw new Error(`Unbekanntes Kürzel: ${kuerzel}`);
    const am = this.#u.uhr.jetzt();
    const sichtung: LokaleSichtung = {
      id: (this.#u.uuid ?? (() => crypto.randomUUID()))(),
      code: kuerzel,
      am,
      tag: lokalerTag(am),
      ort: this.#ort.ort(),
      geloescht: 0,
      offen: 1
    };
    const treffer = await this.#nacheinander(async () => {
      const speicher = this.#speicher!;
      await speicher.sichtungAnlegen(sichtung);
      const vorher = this.#auswertung!;
      this.#uebernehmen([sichtung, ...this.#alleSichtungen].sort(neuesteZuerst), this.#alleSaetze);
      const nachher = this.#auswertung!;
      const alt = new Set(vorher.freigeschaltet.map((f) => f.id));
      const neu = nachher.freigeschaltet.map((f) => f.id).filter((id) => !alt.has(id) && !this.#gefeiert.has(id));
      if (neu.length) {
        for (const id of neu) this.#gefeiert.add(id);
        // Der Eintrag ist gespeichert; scheitert nur der Merker, darf das den Treffer nicht verhindern.
        await speicher.gefeiertErgaenzen(neu).catch(() => {});
      }
      return {
        sichtung,
        vorher,
        nachher,
        punkte: nachher.punkte - vorher.punkte,
        neueErfolge: neu.map((id) => erfolgFinden(id, nachher, stammdaten)).filter((e) => e !== null)
      };
    });
    this.#dienst?.nachEintrag();
    this.#speicherSichern();
    return treffer;
  }

  /** Bittet den Browser einmal, die Daten nicht von selbst zu räumen. */
  #speicherSichern(): void {
    if (this.#gesichert) return;
    this.#gesichert = true;
    globalThis.navigator?.storage
      ?.persist?.()
      .then((ja) => console.info('Dauerhafter Speicher:', ja))
      .catch(() => {});
  }

  async #aendern(arbeit: (speicher: Speicher) => Promise<void>): Promise<void> {
    await this.#angemeldet();
    await this.#nacheinander(async () => {
      await arbeit(this.#speicher!);
      await this.#neuLesen();
    });
    this.#dienst?.nachEintrag();
  }

  loeschen(id: string): Promise<void> {
    return this.#aendern((s) => s.sichtungLoeschen(id));
  }

  satzLoeschen(id: string): Promise<void> {
    return this.#aendern((s) => s.satzLoeschen(id));
  }

  alleFundorteLoeschen(): Promise<void> {
    return this.#aendern((s) => s.orteLoeschen());
  }

  /** Wirft bei leerem oder über 200 Zeichen langem Satz, damit der Server ihn nie ablehnt. */
  async satzBehalten(code: string, text: string): Promise<LokalerSatz> {
    const geprueft = SatzDaten.parse({
      id: (this.#u.uuid ?? (() => crypto.randomUUID()))(),
      code: code.normalize('NFC').toUpperCase(),
      text: text.replaceAll('\0', ''),
      am: this.#u.uhr.jetzt(),
      geloescht: 0
    });
    const satz: LokalerSatz = { ...geprueft, offen: 1 };
    await this.#aendern((s) => s.satzAnlegen(satz));
    return satz;
  }

  /** Falsch, wenn die Berechtigung verweigert wurde; der Schalter bleibt dann aus. */
  async fundortSchalten(an: boolean): Promise<boolean> {
    const erlaubt = an && (await this.#ort.erlaubnisErfragen());
    if (erlaubt) this.#u.ablage.setItem('fundort', 'an');
    else this.#u.ablage.removeItem('fundort');
    this.#ort.setzen(erlaubt);
    return erlaubt === an;
  }

  fundortAuslassen(ja: boolean): void {
    this.#ort.auslassen(ja);
  }

  /** Die Eingabeseite ruft das in `onMount` auf und gibt den Rückgabewert dort zurück. */
  eingabeseite(): () => void {
    return this.#ort.eingabeseite();
  }

  anmelden(name: string, kennwort: string): Promise<Anmeldeergebnis> {
    return this.#anmeldenMit('/api/anmelden', { name, kennwort }, 'Name oder Kennwort stimmt nicht.');
  }

  /** Anmeldung mit dem Token aus einem QR-Code, ohne Name und Kennwort. */
  einladungAnnehmen(token: string): Promise<Anmeldeergebnis> {
    return this.#anmeldenMit('/api/einladung/annehmen', { token }, 'Die Einladung gilt nicht mehr. Bitte um einen neuen Code.');
  }

  async #anmeldenMit(pfad: string, rumpf: object, falsch: string): Promise<Anmeldeergebnis> {
    const netzfehler: Anmeldeergebnis = { ok: false, fehler: 'netz', text: 'Zum Anmelden braucht die App Netz.' };
    // Unter der Sync-Sperre: Während das Cookie wechselt, überträgt kein Tab.
    const ergebnis = await this.#u.sperre(async (): Promise<Anmeldeergebnis> => {
      try {
        const a = await this.#u.netz(pfad, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(rumpf),
          signal: AbortSignal.timeout(ZEITLIMIT_MS)
        });
        if (a.status === 401) return { ok: false, fehler: 'falsche_anmeldung', text: falsch };
        if (a.status === 429) return { ok: false, fehler: 'zu_viele_versuche', text: 'Zu viele Versuche. Bitte später noch einmal probieren.' };
        if (!a.ok) return netzfehler;
        this.#u.ablage.setItem('konto', JSON.stringify(Konto.parse(await a.json())));
        return { ok: true };
      } catch {
        return netzfehler;
      }
    });
    if (ergebnis.ok) {
      await this.start();
      await this.#wechseln();
    }
    return ergebnis;
  }

  /**
   * Meldet ab und entfernt die Daten dieses Kontos vom Gerät. Nicht Übertragenes geht dabei verloren:
   * Die Seite muss bei `offen > 0` vorher fragen. Ohne Netz bleibt die Sitzung auf dem Server bis zum Ablauf.
   */
  async abmelden(): Promise<void> {
    await this.start();
    this.#dienst?.beenden();
    await this.#u.sperre(async () => {
      try {
        await this.#u.netz('/api/abmelden', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: AbortSignal.timeout(5_000)
        });
      } catch {
        // ohne Netz: trotzdem auf dem Gerät abmelden
      }
      this.#u.ablage.removeItem('konto');
      await this.#nacheinander(async () => {
        await this.#speicher?.verwerfen();
        this.#speicher = null;
        await this.#kontoOeffnen();
      });
    });
  }
}

/** Erst beim ersten Zugriff, damit der Build ohne `window` auskommt. */
const browser = (): Umgebung => ({
  netz: (pfad, init) => fetch(pfad, init),
  uhr: echteUhr,
  sperre: webSperre(),
  ablage: localStorage,
  position: navigator.geolocation,
  fenster: window,
  dokument: document
});

export const zustand = new Zustand(browser, standardQuelle);
