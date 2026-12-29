<script lang="ts">
  import { ganz, vergroessern, verschieben, viewBox, Z_MAX, type Ausschnitt } from '#lib/domain/ausschnitt.ts';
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
    /** Getippte Stelle in Kartenmaßen, auch neben einem Kreis */
    onTipp?: (punkt: { x: number; y: number }) => void;
    /** Selbst gesetzter Punkt, z. B. der eigene Tipp */
    nadel?: { x: number; y: number } | null;
    beschreibung?: string;
    legende?: boolean;
  };
  let { daten, kreise = [], farben = {}, neu = {}, onAuswahl, onTipp, nadel = null, beschreibung = 'Deutschlandkarte', legende = true }: Props = $props();

  let svg: SVGSVGElement;
  // Die Schlüsselliste hängt nur von den Umrissen ab, ein Farbwechsel ändert allein Attribute.
  const flaechen = $derived(Object.entries(daten.kreise));

  let ausschnitt = $state.raw<Ausschnitt | null>(null);
  const sicht = $derived(ausschnitt ?? ganz(daten));

  /** Finger oder Maustasten, die gerade auf der Karte liegen */
  const finger = new Map<number, { x: number; y: number }>();
  /** Zurückgelegter Weg; ab ein paar Pixeln ist es Ziehen und kein Antippen */
  let weg = 0;

  const inKarte = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!.inverse());

  function runter(e: PointerEvent) {
    if (!finger.size) weg = 0;
    finger.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }

  function ziehen(e: PointerEvent) {
    const vorher = finger.get(e.pointerId);
    if (!vorher) return;
    const jetzt = { x: e.clientX, y: e.clientY };
    const anderer = [...finger].find(([id]) => id !== e.pointerId)?.[1];
    finger.set(e.pointerId, jetzt);
    weg += Math.hypot(jetzt.x - vorher.x, jetzt.y - vorher.y);
    const massstab = svg.getScreenCTM()!.a;
    if (anderer) {
      weg += 10;
      const alt = Math.hypot(vorher.x - anderer.x, vorher.y - anderer.y);
      const neu = Math.hypot(jetzt.x - anderer.x, jetzt.y - anderer.y);
      const mitte = inKarte((jetzt.x + anderer.x) / 2, (jetzt.y + anderer.y) / 2);
      const groesser = vergroessern(sicht, alt ? neu / alt : 1, mitte, daten);
      ausschnitt = verschieben(groesser, (vorher.x - jetzt.x) / 2 / massstab, (vorher.y - jetzt.y) / 2 / massstab, daten);
    } else if (sicht.z > 1 && weg > 8) {
      // Erst jetzt festhalten, sonst verlöre ein Antippen sein Ziel.
      svg.setPointerCapture(e.pointerId);
      ausschnitt = verschieben(sicht, (vorher.x - jetzt.x) / massstab, (vorher.y - jetzt.y) / massstab, daten);
    }
  }

  const hoch = (e: PointerEvent) => finger.delete(e.pointerId);

  function rad(e: WheelEvent) {
    e.preventDefault();
    ausschnitt = vergroessern(sicht, Math.exp(-e.deltaY / 300), inKarte(e.clientX, e.clientY), daten);
  }

  const knopfZoom = (faktor: number) => (ausschnitt = vergroessern(sicht, faktor, sicht, daten));

  function auswahl(e: MouseEvent) {
    if (weg > 8) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    onTipp?.(inKarte(e.clientX, e.clientY));
    let ags = (e.target as Element).getAttribute('data-ags');
    if (!ags) {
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
  <svg bind:this={svg} viewBox={viewBox(sicht, daten)} class={{ gross: sicht.z > 1 }} role="img" aria-label={beschreibung} onclick={auswahl}
    onpointerdown={runter} onpointermove={ziehen} onpointerup={hoch} onpointercancel={hoch} onwheel={rad}>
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
      {#each neu.punkte ?? [] as p, i (i)}<circle cx={p.x} cy={p.y} r={5 / Math.sqrt(sicht.z)} />{/each}
    </g>
    {#if nadel}<circle class="nadel" cx={nadel.x} cy={nadel.y} r={7 / sicht.z} />{/if}
  </svg>
  <div class="zoom" role="group" aria-label="Karte vergrößern">
    {#if sicht.z > 1}<button type="button" aria-label="Ganze Karte" onclick={() => (ausschnitt = null)}>⤢</button>{/if}
    <button type="button" aria-label="Größer" disabled={sicht.z >= Z_MAX} onclick={() => knopfZoom(1.8)}>+</button>
    <button type="button" aria-label="Kleiner" disabled={sicht.z <= 1} onclick={() => knopfZoom(1 / 1.8)}>−</button>
  </div>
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
  svg { display: block; position: absolute; top: 0; left: -12px; width: calc(100% + 24px); height: 100%; -webkit-tap-highlight-color: transparent; touch-action: pan-y; }
  svg.gross { touch-action: none; cursor: grab; }
  path { vector-effect: non-scaling-stroke; }
  .nadel { fill: var(--warnrot); stroke: var(--flaeche); stroke-width: 2; vector-effect: non-scaling-stroke; pointer-events: none; }
  .zoom { position: absolute; right: -6px; bottom: 0; display: flex; flex-direction: column; gap: 6px; }
  .zoom button { width: 44px; height: 44px; padding: 0; border: 0; border-radius: 14px; background: var(--flaeche); color: var(--tinte); font-size: 24px; font-weight: 600; line-height: 1; cursor: pointer; box-shadow: 0 1px 6px rgb(0 0 0 / 0.18); }
  .zoom button:disabled { opacity: 0.4; }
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
