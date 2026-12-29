// Vorschläge beim Eintragen und Suche in der Sammlung, siehe docs/06-ui.md.
import type { Kuerzel } from './typen.ts';

/** Großbuchstaben A bis Z, Ä, Ö, Ü, höchstens drei. */
export function eingabeBereinigen(text: string): string {
  // erst filtern, dann groß schreiben: aus „ß“ soll nicht „SS“ werden
  return text.normalize('NFC').replace(/[^A-Za-zÄÖÜäöü]/g, '').toUpperCase().slice(0, 3);
}

/** Bis zu drei Kürzel mit diesem Anfang, kürzere zuerst, dann alphabetisch. */
export function vorschlaege(eingabe: string, kuerzel: readonly Kuerzel[], zaehler: Readonly<Record<string, number>>): { kuerzel: Kuerzel; zaehler: number }[] {
  const anfang = eingabeBereinigen(eingabe);
  if (!anfang) return [];
  return kuerzel
    .filter((k) => k.code.startsWith(anfang))
    .sort((a, b) => a.code.length - b.code.length || a.code.localeCompare(b.code, 'de'))
    .slice(0, 3)
    .map((k) => ({ kuerzel: k, zaehler: zaehler[k.code] ?? 0 }));
}

/** Buchstaben, mit denen nach dieser Eingabe noch ein Kürzel weitergeht. */
export function naechsteBuchstaben(eingabe: string, kuerzel: readonly Kuerzel[]): Set<string> {
  const anfang = eingabeBereinigen(eingabe);
  const weiter = new Set<string>();
  for (const { code } of kuerzel) if (code.length > anfang.length && code.startsWith(anfang)) weiter.add(code[anfang.length]!);
  return weiter;
}

/** Klein, Umlaute ausgeschrieben, Satzzeichen als Leerzeichen. */
function falten(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Suche nach Kürzel oder Ort. Die Reihenfolge der Liste bleibt erhalten, eine leere Eingabe liefert alles.
 * Ein oder zwei Zeichen suchen nur Kürzel, sonst fände „GÖ“ auch jeden Ort mit „goe“.
 */
export function sammlungSuchen(eingabe: string, kuerzel: readonly Kuerzel[]): Kuerzel[] {
  const roh = eingabe.normalize('NFC').trim();
  const gefaltet = falten(roh);
  if (!gefaltet) return roh ? [] : [...kuerzel];
  const gross = roh.toUpperCase();
  return kuerzel.filter(
    (k) =>
      k.code.startsWith(gross) ||
      falten(k.code) === gefaltet ||
      (roh.length > 2 && (falten(k.name).includes(gefaltet) || falten(k.herleitung).includes(gefaltet)))
  );
}
