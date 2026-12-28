// Namensgebende Buchstaben im Steckbrief. Die Herleitung zeigt sie groß: „QuedLinBurg“.

export type Abschnitt = { text: string; stark: boolean };

const TRENNER = /[\s,./()-]+/;
const istGross = (z: string) => z !== z.toLowerCase();

/**
 * Teilt den Namen in normale und hervorgehobene Abschnitte, `null`, wenn die Herleitung nicht darin steckt.
 * Leerzeichen, Komma und Bindestrich gelten als gleich („Elbe, Elster“ in „Elbe-Elster“).
 * Mit `code` werden überzählige Großbuchstaben übergangen („Sankt GOAr“ für GOA).
 */
export function hervorheben(name: string, herleitung: string, code?: string): Abschnitt[] | null {
  const woerter = herleitung.split(TRENNER).filter(Boolean);
  if (!woerter.length) return null;
  // Die Trenner sind entfernt, die Wörter enthalten keine Sonderzeichen für reguläre Ausdrücke.
  const muster = new RegExp(woerter.map((w) => `(${w.replace(/[\\^$*+?{}[\]|]/g, '\\$&')})`).join('[\\s,./()-]+'), 'diu');
  const treffer = muster.exec(name);
  if (!treffer) return null;

  let stellen: { stelle: number; zeichen: string }[] = [];
  woerter.forEach((wort, w) => {
    const [anfang] = treffer.indices![w + 1]!;
    for (let i = 0; i < wort.length; i++) if (istGross(wort[i]!)) stellen.push({ stelle: anfang + i, zeichen: wort[i]!.toUpperCase() });
  });
  if (code) {
    let k = 0;
    const passend = stellen.filter((s) => s.zeichen === code[k] && ++k);
    if (k === code.length) stellen = passend;
  }

  const stark = new Set(stellen.map((s) => s.stelle));
  const abschnitte: Abschnitt[] = [];
  for (let i = 0; i < name.length; i++) {
    const letzter = abschnitte.at(-1);
    if (letzter && letzter.stark === stark.has(i)) letzter.text += name[i];
    else abschnitte.push({ text: name[i]!, stark: stark.has(i) });
  }
  return abschnitte;
}
