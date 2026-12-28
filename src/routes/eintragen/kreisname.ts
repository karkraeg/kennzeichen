import type { Kreis } from '#lib/domain/typen.ts';

/** „Kreis Gütersloh“; Städte und Namen, die schon „Kreis“ oder „Region“ enthalten, bleiben wie sie sind. */
export function kreisname(ags: string, kreise: readonly Kreis[]): string | null {
  const k = kreise.find((x) => x.ags === ags);
  if (!k) return null;
  return /kreis|region|verband/i.test(k.name) || /stadt/i.test(k.bez) ? k.name : `Kreis ${k.name}`;
}
