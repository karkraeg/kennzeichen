// Gemeinsame Typen, siehe docs/02-datenmodell.md. Änderungen nur durch die Hauptsitzung.
export type Sichtung = { id: string; code: string; am: number; tag: string; ort: string | null; geloescht: 0 | 1 };
export type Satz = { id: string; code: string; text: string; am: number; geloescht: 0 | 1 };

export type Kuerzel = {
  code: string;
  name: string;
  herleitung: string;
  land: string;
  bl: string;
  kreise: string[];
  haupt: boolean;
  gemeinde: string | null;
  altkreis: string | null;
  punkt: { x: number; y: number };
  flotte: boolean;
  bestand: number;
  bestandArt: 'amtlich' | 'annahme' | 'geschaetzt';
  punkte: number;
};

export type Kreis = {
  ags: string;
  name: string;
  label: string;
  bez: string;
  bl: string;
  land: string;
  flaecheKm2: number;
  x: number;
  y: number;
  nachbarn: string[];
  grenze: boolean;
  kueste: boolean;
  einwohner: number | null;
  kuerzel: string[];
};

export type Karte = {
  breite: number;
  hoehe: number;
  kreise: Record<string, string>;
  laender: { id: string; name: string; d: string }[];
  altkreise: Record<string, string>;
};

/** ags -> Polygone -> Ringe (erster außen, weitere Löcher) -> [lon, lat, …] in 1/10000 Grad */
export type Ortung = Record<string, number[][][]>;

export type Ortstext = { text: string; url: string; titel: string; lizenz: string; abgerufen: string };

export type ErfolgRegel =
  | { art: 'anzahl' | 'neuAmTag' | 'laender' | 'jeKuerzel'; ziel: number }
  | { art: 'kreise'; ziel: number; merkmal?: 'kueste' | 'grenze'; ags?: string[] }
  | { art: 'nachbarn' }
  | { art: 'punktwert'; mindestens: number; ziel: number }
  | { art: 'landKomplett'; ausser: string[] };

export type Erfolg = {
  id: string;
  name: string;
  text: string;
  zeichen: 'pfeil' | 'kreis' | 'dreieck-unten' | 'achteck' | 'schild' | 'wellen' | 'berg' | 'raute';
  aufschrift?: string;
  regel: ErfolgRegel;
};

export type Stammdaten = { kuerzel: Kuerzel[]; kreise: Kreis[]; erfolge: Erfolg[] };

export type Stufe = 0 | 1 | 2 | 3;

/** Ergebnis von auswerten(sichtungen, stammdaten, heimat, jetzt). Form wie `erwartet` in den Testvektoren. */
export type Auswertung = {
  zaehler: Record<string, number>;
  punkte: number;
  gesammelt: number;
  stufen: Record<string, Stufe>;
  kreisStufen: Record<string, Stufe>;
  neu: string[];
  fortschritt: Record<string, { stand: number; ziel: number }>;
  freigeschaltet: { id: string; am: number }[];
};
