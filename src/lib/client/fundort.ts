// Freiwilliger Fundort. Koordinaten bleiben in dieser Klasse im Arbeitsspeicher; nach außen geht nur der Kreisschlüssel.
import { kreisAn } from '#lib/domain/ortung.ts';
import type { Ortung } from '#lib/domain/typen.ts';
import type { Uhr } from './sync.ts';

/** `aus`, `sucht`, `verweigert`, `ohne` oder ein Kreisschlüssel */
export type FundortStand = 'aus' | 'sucht' | 'verweigert' | 'ohne' | (string & {});
export type PositionsQuelle = Pick<Geolocation, 'watchPosition' | 'clearWatch' | 'getCurrentPosition'>;

export const HOECHSTALTER_MS = 2 * 60_000;
export const GENAUIGKEIT_M = 5_000;
const OPTIONEN: PositionOptions = { enableHighAccuracy: false, maximumAge: 60_000 };
const VERWEIGERT = 1;

type Umgebung = {
  quelle: PositionsQuelle | undefined;
  uhr: Uhr;
  ortung: () => Promise<Ortung>;
  beiAenderung: (stand: FundortStand) => void;
};

export class Fundort {
  #u: Umgebung;
  #an = false;
  #seiten = 0;
  #sichtbar = true;
  #auslassen = false;
  #verweigert = false;
  #wache: number | null = null;
  #position: { lat: number; lon: number; genauigkeit: number; zeit: number } | null = null;
  #ortung: Ortung | null = null;
  #ablauf: (() => void) | null = null;

  constructor(umgebung: Umgebung) {
    this.#u = umgebung;
  }

  setzen(an: boolean): void {
    this.#an = an;
    if (an) this.#laden();
    else {
      this.#position = null;
      this.#verweigert = false;
      this.#auslassen = false;
    }
    this.#abgleichen();
  }

  /** Fragt beim Einschalten nach der Berechtigung. Falsch nur, wenn sie verweigert wird oder es keine Ortung gibt. */
  erlaubnisErfragen(): Promise<boolean> {
    const quelle = this.#u.quelle;
    if (!quelle) return Promise.resolve(false);
    return new Promise((fertig) => {
      quelle.getCurrentPosition(
        () => fertig(true),
        (f) => fertig(f.code !== VERWEIGERT),
        { ...OPTIONEN, timeout: 10_000 }
      );
    });
  }

  /** Die Eingabeseite ist offen. Der Rückgabewert meldet sie wieder ab. */
  eingabeseite(): () => void {
    this.#seiten++;
    if (this.#an) this.#laden();
    this.#abgleichen();
    let offen = true;
    return () => {
      if (!offen) return;
      offen = false;
      if (--this.#seiten === 0) {
        this.#position = null;
        this.#auslassen = false;
      }
      this.#abgleichen();
    };
  }

  sichtbar(ja: boolean): void {
    this.#sichtbar = ja;
    this.#abgleichen();
  }

  auslassen(ja: boolean): void {
    this.#auslassen = ja;
    this.#melden();
  }

  /** Der Kreis für den nächsten Eintrag. Antwortet sofort, wartet nie auf die Ortung. */
  ort(): string | null {
    const p = this.#position;
    if (!this.#an || this.#auslassen || this.#verweigert || !p || !this.#ortung) return null;
    if (this.#u.uhr.jetzt() - p.zeit > HOECHSTALTER_MS || !(p.genauigkeit <= GENAUIGKEIT_M)) return null;
    return kreisAn(p.lat, p.lon, this.#ortung);
  }

  stand(): FundortStand {
    if (!this.#an) return 'aus';
    if (this.#verweigert) return 'verweigert';
    if (this.#auslassen) return 'ohne';
    return this.ort() ?? 'sucht';
  }

  #melden(): void {
    this.#u.beiAenderung(this.stand());
  }

  #laden(): void {
    if (this.#ortung) return;
    this.#u.ortung().then(
      (o) => {
        this.#ortung = o;
        this.#melden();
      },
      () => {} // ohne Umrisse gibt es keinen Ort, der nächste Aufruf versucht es wieder
    );
  }

  #abgleichen(): void {
    const quelle = this.#u.quelle;
    const soll = this.#an && this.#seiten > 0 && this.#sichtbar && !this.#verweigert;
    if (quelle && soll && this.#wache === null) {
      this.#wache = quelle.watchPosition(
        ({ coords, timestamp }) => {
          const jetzt = this.#u.uhr.jetzt();
          this.#position = { lat: coords.latitude, lon: coords.longitude, genauigkeit: coords.accuracy, zeit: Math.min(timestamp, jetzt) };
          this.#ablauf?.();
          this.#ablauf = this.#u.uhr.nach(this.#position.zeit + HOECHSTALTER_MS + 1 - jetzt, () => this.#melden());
          this.#melden();
        },
        (f) => {
          if (f.code !== VERWEIGERT) return; // kein Signal: die letzte Position altert von selbst
          this.#verweigert = true;
          this.#position = null;
          this.#abgleichen();
        },
        OPTIONEN
      );
    } else if (quelle && !soll && this.#wache !== null) {
      quelle.clearWatch(this.#wache);
      this.#wache = null;
      this.#ablauf?.();
    }
    this.#melden();
  }
}
