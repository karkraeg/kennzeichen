<script lang="ts">
  import type { Karte, Stufe } from '#lib/domain/typen.ts';

  type Props = {
    daten: Karte;
    /** Mittelpunkte der Kreise (aus kreise.json), für Fehlgriffe neben Deutschland */
    kreise?: { ags: string; x: number; y: number }[];
    /** Stufe je Kreisschlüssel, fehlende sind offen */
    farben?: Record<string, Stufe>;
    /** Neue Kürzel: ganze Kreise (ags), Altkreise (Schlüssel in daten.altkreise) oder Punkte */
    neu?: { kreise?: string[]; altkreise?: string[]; punkte?: { x: number; y: number }[] };
    onAuswahl?: (ags: string) => void;
    beschreibung?: string;
    legende?: boolean;
  };
  let { daten, kreise = [], farben = {}, neu = {}, onAuswahl, beschreibung = 'Deutschlandkarte', legende = true }: Props = $props();

  let svg: SVGSVGElement;
  // Die Schlüsselliste hängt nur von den Umrissen ab, ein Farbwechsel ändert allein Attribute.
  const flaechen = $derived(Object.entries(daten.kreise));

  function auswahl(e: MouseEvent) {
    let ags = (e.target as Element).getAttribute('data-ags');
    const matrix = svg.getScreenCTM();
    if (!ags && matrix) {
      let naechste = 24; // Bildschirm-Pixel
      for (const k of kreise) {
        const p = new DOMPoint(k.x, k.y).matrixTransform(matrix);
        const abstand = Math.hypot(p.x - e.clientX, p.y - e.clientY);
        if (abstand <= naechste) { naechste = abstand; ags = k.ags; }
      }
    }
    if (ags) onAuswahl?.(ags);
  }
</script>

<div class="karte">
  <!-- Tastatur und Vorlesen laufen über die Sammlung, siehe docs/06-ui.md -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <svg bind:this={svg} viewBox="0 0 {daten.breite} {daten.hoehe}" role="img" aria-label={beschreibung} onclick={auswahl}>
    <g class="kreise">
      {#each flaechen as [ags, d] (ags)}
        <path {d} data-ags={ags} data-stufe={farben[ags] ?? 0} />
      {/each}
    </g>
    <g class="laender">
      {#each daten.laender as land (land.id)}<path d={land.d} />{/each}
    </g>
    <g class="neu">
      {#each neu.kreise ?? [] as ags (ags)}<path d={daten.kreise[ags]} />{/each}
      {#each neu.altkreise ?? [] as name (name)}<path d={daten.altkreise[name]} />{/each}
      {#each neu.punkte ?? [] as p, i (i)}<circle cx={p.x} cy={p.y} r="5" />{/each}
    </g>
  </svg>
  {#if legende}
    <ul aria-label="Legende">
      <li><span class="neu-feld"></span>neu</li>
      <li><span style:background="var(--stufe-1)"></span>ab 1×</li>
      <li><span style:background="var(--stufe-2)"></span>ab 5×</li>
      <li><span style:background="var(--stufe-3)"></span>ab 25×</li>
    </ul>
  {/if}
</div>

<style>
  .karte { position: relative; height: 100%; min-height: 0; }
  /* darf 12 px über den Seitenrand ragen, nie mehr */
  svg { display: block; position: absolute; top: 0; left: -12px; width: calc(100% + 24px); height: 100%; -webkit-tap-highlight-color: transparent; }
  .kreise path { fill: var(--stufe-0); stroke: var(--flaeche); stroke-width: 0.5; cursor: pointer; }
  .kreise path[data-stufe='1'] { fill: var(--stufe-1); }
  .kreise path[data-stufe='2'] { fill: var(--stufe-2); }
  .kreise path[data-stufe='3'] { fill: var(--stufe-3); }
  .laender, .neu { pointer-events: none; stroke-linejoin: round; }
  .laender { fill: none; stroke: var(--flaeche); stroke-width: 1.5; }
  .neu { fill: var(--gelb); stroke: var(--tinte); stroke-width: 1.6; }
  ul {
    position: absolute; left: 0; top: 0; margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column;
    gap: 5px; font-size: 13px; font-weight: 500; color: var(--text-2); pointer-events: none;
  }
  li { display: flex; align-items: center; gap: 7px; }
  li span { width: 14px; height: 14px; border-radius: 4px; }
  .neu-feld { background: var(--gelb); border: 1.5px solid var(--tinte); }
</style>
