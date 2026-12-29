// Ausschnitt der Karte beim Vergrößern: Faktor und Mittelpunkt in Kartenmaßen.

export type Ausschnitt = { z: number; x: number; y: number };
type Mass = { breite: number; hoehe: number };

export const Z_MAX = 8;

export const ganz = ({ breite, hoehe }: Mass): Ausschnitt => ({ z: 1, x: breite / 2, y: hoehe / 2 });

/** Der Ausschnitt bleibt immer innerhalb der Karte. */
function begrenzen(a: Ausschnitt, { breite, hoehe }: Mass): Ausschnitt {
  const z = Math.min(Z_MAX, Math.max(1, a.z));
  const halbB = breite / z / 2;
  const halbH = hoehe / z / 2;
  return { z, x: Math.min(breite - halbB, Math.max(halbB, a.x)), y: Math.min(hoehe - halbH, Math.max(halbH, a.y)) };
}

/** Vergrößert um `faktor`; der Kartenpunkt `um` bleibt dabei an seiner Stelle. */
export function vergroessern(a: Ausschnitt, faktor: number, um: { x: number; y: number }, mass: Mass): Ausschnitt {
  const z = Math.min(Z_MAX, Math.max(1, a.z * faktor));
  const anteil = a.z / z;
  return begrenzen({ z, x: um.x + (a.x - um.x) * anteil, y: um.y + (a.y - um.y) * anteil }, mass);
}

export const verschieben = (a: Ausschnitt, dx: number, dy: number, mass: Mass): Ausschnitt => begrenzen({ z: a.z, x: a.x + dx, y: a.y + dy }, mass);

export function viewBox(a: Ausschnitt, { breite, hoehe }: Mass): string {
  const b = breite / a.z;
  const h = hoehe / a.z;
  return `${a.x - b / 2} ${a.y - h / 2} ${b} ${h}`;
}
