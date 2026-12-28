// Fundort auf Kreisebene, siehe docs/04-spielregeln.md. Die Koordinaten verlassen diese Rechnung nicht.
import type { Ortung } from './typen.ts';

const TOLERANZ_M = 1000;
const M_JE_GRAD_BREITE = 111_200;
const EINHEIT = 10_000; // Umrisse liegen in 1/10000 Grad vor

type Flaeche = { ags: string; ringe: number[][]; w: number; s: number; o: number; n: number };

const speicher = new WeakMap<Ortung, Flaeche[]>();

/** Umschließende Rechtecke je Polygon, einmal je Datensatz. */
function flaechen(ortung: Ortung): Flaeche[] {
  let liste = speicher.get(ortung);
  if (liste) return liste;
  liste = [];
  for (const [ags, polygone] of Object.entries(ortung)) {
    for (const ringe of polygone) {
      const f: Flaeche = { ags, ringe, w: Infinity, s: Infinity, o: -Infinity, n: -Infinity };
      const aussen = ringe[0]!;
      for (let i = 0; i < aussen.length; i += 2) {
        f.w = Math.min(f.w, aussen[i]!);
        f.o = Math.max(f.o, aussen[i]!);
        f.s = Math.min(f.s, aussen[i + 1]!);
        f.n = Math.max(f.n, aussen[i + 1]!);
      }
      liste.push(f);
    }
  }
  speicher.set(ortung, liste);
  return liste;
}

function imRing(r: number[], x: number, y: number): boolean {
  let drin = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i]!, yi = r[i + 1]!, xj = r[j]!, yj = r[j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) drin = !drin;
  }
  return drin;
}

/** Quadrat des Abstands in Metern vom Punkt zur Grenze des Rings, eben gerechnet. */
function abstand2(r: number[], x: number, y: number, mx: number, my: number): number {
  let kleinster = Infinity;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ax = (r[j]! - x) * mx, ay = (r[j + 1]! - y) * my;
    const dx = (r[i]! - x) * mx - ax, dy = (r[i + 1]! - y) * my - ay;
    const laenge = dx * dx + dy * dy;
    const t = laenge ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / laenge)) : 0;
    const px = ax + t * dx, py = ay + t * dy;
    kleinster = Math.min(kleinster, px * px + py * py);
  }
  return kleinster;
}

export function kreisAn(lat: number, lon: number, ortung: Ortung): string | null {
  const x = lon * EINHEIT, y = lat * EINHEIT;
  const liste = flaechen(ortung);
  for (const f of liste) {
    if (x < f.w || x > f.o || y < f.s || y > f.n) continue;
    const [aussen, ...loecher] = f.ringe;
    if (imRing(aussen!, x, y) && !loecher.some((l) => imRing(l, x, y))) return f.ags;
  }
  // Sonst die nächste Grenze innerhalb von 1 km
  const my = M_JE_GRAD_BREITE / EINHEIT;
  const mx = my * Math.cos((lat * Math.PI) / 180);
  const randX = TOLERANZ_M / mx, randY = TOLERANZ_M / my;
  let naechster: string | null = null;
  let kleinster = TOLERANZ_M * TOLERANZ_M;
  for (const f of liste) {
    if (x < f.w - randX || x > f.o + randX || y < f.s - randY || y > f.n + randY) continue;
    for (const ring of f.ringe) {
      const d = abstand2(ring, x, y, mx, my);
      if (d <= kleinster) {
        kleinster = d;
        naechster = f.ags;
      }
    }
  }
  return naechster;
}
