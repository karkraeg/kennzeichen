// Satzspiel, siehe docs/04-spielregeln.md. Ein Schild wird als „OS KA“ geschrieben.

/** Diese Buchstabenfolgen erzeugt die App nicht. */
export const VERBOTEN: readonly string[] = ['HJ', 'KZ', 'NS', 'SA', 'SS'];

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const PAARE = ALPHABET.flatMap((a) => ALPHABET.map((b) => a + b)).filter((p) => !VERBOTEN.includes(p));
const OHNE_UMLAUT: Record<string, string> = { Ä: 'A', Ö: 'O', Ü: 'U' };

/** Je Buchstabe des Schilds genau ein Wort. `fehltBei` ist der Index des ersten falschen oder überzähligen Worts. */
export function satzPruefen(schild: string, woerter: readonly string[]): { gueltig: true } | { gueltig: false; fehltBei: number } {
  const buchstaben = [...schild.normalize('NFC').toUpperCase().replace(/\s/g, '')];
  for (const [i, buchstabe] of buchstaben.entries()) {
    const wort = (woerter[i] ?? '').normalize('NFC').trim();
    const anfang = wort.charAt(0).toUpperCase();
    if (!anfang || /\s/.test(wort) || (anfang !== buchstabe && anfang !== OHNE_UMLAUT[buchstabe])) return { gueltig: false, fehltBei: i };
  }
  return woerter.length > buchstaben.length ? { gueltig: false, fehltBei: buchstaben.length } : { gueltig: true };
}

/**
 * Liest ein eingetipptes Schild. Ziffern samt nachgestelltem E oder H werden verworfen.
 * Kürzel und Buchstaben müssen getrennt sein, weil „OSKA“ nicht eindeutig ist.
 * Ob es das Kürzel gibt, prüft der Aufrufer.
 */
export function schildLesen(text: string): string | null {
  const bereinigt = text
    .normalize('NFC')
    .replace(/\d\s*[EHeh]?\s*$/, '')
    .replace(/\d/g, '')
    .replace(/[\s\-–·.]+/g, ' ')
    .trim();
  return /^[A-Za-zÄÖÜäöü]{1,3} [A-Za-zÄÖÜäöü]{1,2}$/.test(bereinigt) ? bereinigt.toUpperCase() : null;
}

/** Das Schild zu einem behaltenen Satz: Kürzel und die Anfangsbuchstaben der übrigen Wörter. */
export function schildAusSatz(code: string, text: string): string {
  const woerter = text.normalize('NFC').trim().split(/\s+/);
  const rest = woerter.slice([...code].length).map((w) => w.charAt(0).toUpperCase());
  return `${code} ${rest.join('')}`.trim();
}

/**
 * Zufälliges Schild: meist ein gesammeltes Kürzel und meist zwei Buchstaben (je 4 von 5 Fällen).
 * `zufall` liefert Werte in [0, 1). Für den Steckbrief nur dessen Kürzel übergeben.
 */
export function zufallsschild(kuerzel: readonly { code: string }[], gesammelt: Iterable<string>, zufall: () => number): string {
  const waehlen = <T>(liste: readonly T[]): T => liste[Math.floor(zufall() * liste.length)]!;
  const alle = kuerzel.map((k) => k.code).filter((c) => !VERBOTEN.includes(c));
  if (!alle.length) throw new Error('Keine Kürzel');
  const menge = new Set(gesammelt);
  const eigene = alle.filter((c) => menge.has(c));
  const code = waehlen(eigene.length && zufall() < 0.8 ? eigene : alle);
  // Auch über die Grenze darf keine verbotene Folge entstehen (S SG, K ZI, H JN).
  const passt = (rest: string) => !VERBOTEN.includes(code.slice(-1) + rest.charAt(0));
  const rest = waehlen((zufall() < 0.8 ? PAARE : ALPHABET).filter(passt));
  return `${code} ${rest}`;
}
