// Welche Spiele beim Eintragen mitlaufen. Gilt für dieses Gerät, nicht für das Konto.

export type Spiel = 'raten' | 'karte' | 'satz';

export const SPIELE: readonly { id: Spiel; name: string; text: string }[] = [
  { id: 'raten', name: 'Erst raten', text: 'Die Ortsnamen bleiben verdeckt, dann wählst du aus vier Orten.' },
  { id: 'karte', name: 'Auf der Karte zeigen', text: 'Tipp an, wo das Kennzeichen ungefähr zu Hause ist.' },
  { id: 'satz', name: 'Satz bilden', text: 'Gib die Buchstaben danach ein und mach einen Satz daraus.' }
];

function lesen(): Spiel[] {
  if (typeof localStorage === 'undefined') return [];
  const namen = (localStorage.getItem('spiele') ?? '').split(',');
  return SPIELE.map((s) => s.id).filter((id) => namen.includes(id));
}

let an = $state.raw<Spiel[]>(lesen());

export const spiele = {
  /** in der Reihenfolge, in der sie laufen */
  get an(): readonly Spiel[] { return an; },
  /** Wer raten will, darf den Ort nicht schon beim Tippen lesen. */
  get verdeckt(): boolean { return an.includes('raten') || an.includes('karte'); },
  schalten(id: Spiel, ein: boolean): void {
    an = SPIELE.map((s) => s.id).filter((s) => (s === id ? ein : an.includes(s)));
    localStorage.setItem('spiele', an.join(','));
  }
};
