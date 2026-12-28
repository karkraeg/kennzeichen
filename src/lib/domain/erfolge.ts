// Was die Seite „Erfolge“ und die Treffer-Ansicht zeigen, siehe docs/04-spielregeln.md.
import type { Auswertung, Erfolg, Stammdaten } from './typen.ts';
import { indexieren } from './auswertung.ts';

export type ErfolgEintrag = {
  /** wie in `freigeschaltet`, bei Erfolgen je Kürzel `stammgast:<code>` */
  id: string;
  erfolg: Erfolg;
  /** Name und Text mit ersetzten Platzhaltern */
  name: string;
  text: string;
  /** Zeitpunkt der Freischaltung, `null` solange offen */
  am: number | null;
  code?: string;
  stand?: number;
  ziel?: number;
};

export function platzhalterErsetzen(text: string, werte: { name: string; code: string; n: number }): string {
  return text.replace(/\{(name|code|n)\}/g, (_, feld: keyof typeof werte) => String(werte[feld]));
}

function eintrag(id: string, am: number | null, auswertung: Auswertung, stammdaten: Stammdaten): ErfolgEintrag | null {
  const [basis, code] = id.split(':') as [string, string?];
  const erfolg = stammdaten.erfolge.find((e) => e.id === basis);
  if (!erfolg) return null;
  if (code === undefined) return { id, erfolg, name: erfolg.name, text: erfolg.text, am, ...auswertung.fortschritt[id] };
  const werte = { name: indexieren(stammdaten).kuerzel.get(code)?.name ?? code, code, n: auswertung.zaehler[code] ?? 0 };
  return { id, erfolg, code, am, name: platzhalterErsetzen(erfolg.name, werte), text: platzhalterErsetzen(erfolg.text, werte) };
}

/** Ein freigeschalteter Erfolg nach seiner Id, sonst `null`. */
export function erfolgFinden(id: string, auswertung: Auswertung, stammdaten: Stammdaten): ErfolgEintrag | null {
  const f = auswertung.freigeschaltet.find((x) => x.id === id);
  return f ? eintrag(f.id, f.am, auswertung, stammdaten) : null;
}

export function erfolgsAnzeige(
  auswertung: Auswertung,
  stammdaten: Stammdaten
): { zuletzt: ErfolgEintrag | null; fastGeschafft: ErfolgEintrag[]; erreicht: ErfolgEintrag[] } {
  const erreicht = auswertung.freigeschaltet
    .map((f) => eintrag(f.id, f.am, auswertung, stammdaten))
    .filter((e) => e !== null)
    .reverse();
  const zuletzt = erreicht.shift() ?? null;

  const fertig = new Set(auswertung.freigeschaltet.map((f) => f.id));
  const anteil = (e: ErfolgEintrag) => e.stand! / e.ziel!;
  const fastGeschafft = stammdaten.erfolge
    .filter((e) => e.regel.art !== 'jeKuerzel' && !fertig.has(e.id))
    .map((e) => eintrag(e.id, null, auswertung, stammdaten)!)
    .filter((e) => (e.ziel ?? 0) > 0) // ohne Heimatkreis hat „Alle Nachbarn“ kein Ziel
    .sort((a, b) => anteil(b) - anteil(a))
    .slice(0, 3);

  return { zuletzt, fastGeschafft, erreicht };
}
