// Spiele beim Eintragen, siehe docs/04-spielregeln.md.

/** Kilometer je Kartenmaß, gemittelt über Deutschland. Für „ungefähr“ genau genug. */
export const KM_JE_MASS = 1.65;

/** Vier Orte zur Wahl, der richtige ist dabei. Die falschen beginnen möglichst mit demselben Buchstaben. */
export function ortsauswahl(code: string, kuerzel: readonly { code: string; name: string; kreise: readonly string[] }[], zufall: () => number): string[] {
  const richtig = kuerzel.find((k) => k.code === code)!;
  const mischen = <T>(liste: T[]): T[] => {
    for (let i = liste.length - 1; i > 0; i--) {
      const j = Math.floor(zufall() * (i + 1));
      [liste[i], liste[j]] = [liste[j]!, liste[i]!];
    }
    return liste;
  };
  // Was denselben Kreis meint, wäre auch richtig und scheidet aus.
  const falsch = kuerzel.filter((k) => k.name !== richtig.name && !k.kreise.some((a) => richtig.kreise.includes(a)));
  const aehnlich = mischen(falsch.filter((k) => k.name[0] === code[0]));
  const namen = new Set([richtig.name]);
  for (const k of [...aehnlich, ...mischen([...falsch])]) {
    if (namen.size === 4) break;
    namen.add(k.name);
  }
  return mischen([...namen]);
}

/** Entfernung vom getippten Punkt zum nächsten der Kreise, in Kilometern auf 10 gerundet. */
export function abstandKm(tipp: { x: number; y: number }, kreise: readonly { x: number; y: number }[]): number {
  const masse = Math.min(...kreise.map((k) => Math.hypot(k.x - tipp.x, k.y - tipp.y)));
  return Math.round((masse * KM_JE_MASS) / 10) * 10;
}
