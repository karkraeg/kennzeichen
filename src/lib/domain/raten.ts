// Ratespiel: Passt der getippte Ort zum Kennzeichen?

/** Zusätze, die man beim Raten weglassen darf: „Frankfurt“ statt „Frankfurt am Main“ */
const ZUSATZ = /\s(am|an der|an|in der|i\.?d\.?|im|ob der|vor der|a\.d\.)[\s.].*$/;

function glaetten(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/^\s*(land|stadt|kreis|region|hansestadt)\s*kreis\s+|^\s*(landkreis|stadt|kreis|region|hansestadt)\s+/, '')
    .replace(/[^a-z]/g, '');
}

/** Alle Schreibweisen, die für einen Namen gelten */
function fassungen(name: string): string[] {
  const voll = name.replace(/a\.\s?d\.\s?/g, 'an der ');
  const kurz = voll.replace(ZUSATZ, '');
  return [voll, kurz, kurz.replace(/[\s-]*kreis$/i, ''), kurz.replace(/^Bad\s+/, '')].map(glaetten).filter((f) => f.length > 1);
}

/** Höchstens ein Tippfehler: ein Buchstabe falsch, zu viel oder zu wenig */
function fastGleich(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  const rest = (s: string, ab: number) => s.slice(i + ab);
  return rest(a, 1) === rest(b, 1) || rest(a, 0) === rest(b, 1) || rest(a, 1) === rest(b, 0);
}

/** `namen`: Ort oder Kreis des Kennzeichens, die heutigen Kreise und die Herleitung */
export function ortRichtig(tipp: string, namen: readonly string[]): boolean {
  const geraten = fassungen(tipp);
  return namen.flatMap(fassungen).some((n) => geraten.some((g) => fastGleich(g, n)));
}
