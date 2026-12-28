// Anzeigenamen der Kreise im Steckbrief.
import type { Kreis } from '#lib/domain/typen.ts';

const STADTSTAATEN = ['02000', '11000'];
const istStadt = (k: Kreis) => k.bez === 'Kreisfreie Stadt' || k.bez === 'Stadtkreis';
/** „Heidekreis“ oder „Region Hannover“ tragen die Art schon im Namen. */
const sprichtFuerSich = (name: string) => /kreis|region|verband/i.test(name);

/** „Landkreis Harz“, „Kreis Gütersloh“, „Stadt München“, „Berlin“ */
export function kreisName(k: Kreis): string {
  if (STADTSTAATEN.includes(k.ags)) return k.name;
  if (istStadt(k)) return `Stadt ${k.name}`;
  return sprichtFuerSich(k.name) ? k.name : `${k.bez} ${k.name}`;
}

export function aufzaehlung(teile: string[]): string {
  return teile.length < 2 ? (teile[0] ?? '') : `${teile.slice(0, -1).join(', ')} und ${teile.at(-1)}`;
}

/** Alle Kreise mit ihrem Land, je Land zusammengefasst. */
export function kreiseMitLand(kreise: Kreis[]): string {
  return [...Map.groupBy(kreise, (k) => k.land)]
    .map(([land, l]) => (l.length === 1 && STADTSTAATEN.includes(l[0]!.ags) ? land : `${aufzaehlung(l.map(kreisName))}, ${land}`))
    .join('; ');
}

/** Überschrift der übrigen Kürzel: „Auch im Landkreis Harz“ */
export function auchIn(kreise: Kreis[]): string {
  if (kreise.length !== 1) return 'Auch in diesen Kreisen';
  const k = kreise[0]!;
  const name = kreisName(k);
  if (STADTSTAATEN.includes(k.ags)) return `Auch in ${name}`;
  return /^(Stadt |Städteregion|Region )/.test(name) ? `Auch in der ${name}` : `Auch im ${name}`;
}
