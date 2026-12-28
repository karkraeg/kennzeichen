<script lang="ts">
  import type { Karte } from '#lib/domain/typen.ts';

  type Props = {
    daten: Karte;
    kreise?: string[];
    altkreis?: string | null;
    punkt?: { x: number; y: number } | null;
    beschreibung: string;
    breite?: number;
    hoehe?: number;
  };
  let { daten, kreise = [], altkreis = null, punkt = null, beschreibung, breite = 150, hoehe = 202 }: Props = $props();
  const umriss = $derived(daten.laender.map((l) => l.d).join(''));
</script>

<svg width={breite} height={hoehe} viewBox="0 0 {daten.breite} {daten.hoehe}" role="img" aria-label={beschreibung}>
  <path class="land" d={umriss} />
  <g class="lage">
    {#if altkreis && daten.altkreise[altkreis]}
      <path d={daten.altkreise[altkreis]} />
    {:else}
      {#each kreise as ags (ags)}<path d={daten.kreise[ags]} />{/each}
    {/if}
    {#if punkt}<circle cx={punkt.x} cy={punkt.y} r="7" />{/if}
  </g>
</svg>

<style>
  svg { display: block; flex: none; }
  .land { fill: color-mix(in srgb, var(--stufe-0) 94%, var(--tinte)); stroke: var(--flaeche); stroke-width: 2; stroke-linejoin: round; }
  .lage { fill: var(--tinte); stroke: var(--tinte); stroke-width: 5; stroke-linejoin: round; }
</style>
