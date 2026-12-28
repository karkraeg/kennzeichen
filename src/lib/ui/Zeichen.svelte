<script lang="ts">
  import type { Erfolg } from '#lib/domain/typen.ts';

  // Allgemein gehaltene Schilderformen. Schmuck: Der Name des Erfolgs steht immer daneben.
  type Props = { zeichen: Erfolg['zeichen']; aufschrift?: string; groesse?: number };
  let { zeichen, aufschrift = '', groesse = 60 }: Props = $props();
  const kasten = $derived(zeichen === 'raute' ? 92 : ['wellen', 'berg', 'achteck'].includes(zeichen) ? 52 : 60);
</script>

<svg class="hell" width={groesse} height={groesse} viewBox="0 0 {kasten} {kasten}" aria-hidden="true">
  {#if zeichen === 'pfeil'}
    <rect x="3" y="3" width="54" height="54" rx="8" class="blau" />
    <path d="M30 14v32M30 14l-9 10M30 14l9 10" class="strich" stroke-width="5" />
  {:else if zeichen === 'kreis'}
    <circle cx="30" cy="30" r="25" class="rot" stroke-width="7" />
    <text x="30" y="39" font-size={aufschrift.length > 2 ? 23 : 27}>{aufschrift}</text>
  {:else if zeichen === 'dreieck-unten'}
    <path d="M4 8h52L30 54z" class="rot" stroke-width="6" />
    <text x="30" y="31" font-size="19">{aufschrift}</text>
  {:else if zeichen === 'achteck'}
    <path d="M16 2h20l14 14v20L36 50H16L2 36V16z" class="gruen" />
    <path d="M16 18h20M16 26h20M16 34h12" class="strich" stroke-width="3.5" />
  {:else if zeichen === 'schild'}
    <rect x="2" y="12" width="56" height="36" rx="6" class="gelb" stroke-width="3" />
    {#if aufschrift}<text x="30" y="38" font-size="22">{aufschrift}</text>
    {:else}<path d="M13 25h34M13 35h22" class="dunkel" />{/if}
  {:else if zeichen === 'wellen'}
    <circle cx="26" cy="26" r="24" class="blau" />
    <path d="M8 30c5 0 5-5 9-5s5 5 9 5 5-5 9-5 5 5 9 5M12 39c4 0 5-4 8-4s4 4 7 4 4-4 7-4 4 4 7 4" class="strich" stroke-width="3" />
    <circle cx="34" cy="15" r="5" class="weiss" />
  {:else if zeichen === 'berg'}
    <path d="M26 5L49 45H3z" class="rot" stroke-width="5" />
    <path d="M14 40l8-12 5 7 4-5 7 10z" class="tinte" />
  {:else}
    <path d="M46 3L89 46 46 89 3 46z" class="rand" stroke-width="4" />
    <path d="M46 13L79 46 46 79 13 46z" class="gelb" stroke-width="2.5" />
    <text x="46" y="56" font-size={aufschrift.length > 3 ? 24 : 29}>{aufschrift}</text>
  {/if}
</svg>

<style>
  svg { display: block; flex: none; stroke-linejoin: round; stroke-linecap: round; }
  .blau { fill: var(--blau); }
  .gruen { fill: var(--gruen); }
  .weiss { fill: var(--flaeche); }
  .tinte { fill: var(--tinte); }
  .rot { fill: var(--flaeche); stroke: var(--warnrot); }
  .gelb { fill: var(--gelb); stroke: var(--tinte); }
  .rand { fill: var(--flaeche); stroke: var(--flaeche); }
  .strich { fill: none; stroke: var(--flaeche); }
  .dunkel { fill: none; stroke: var(--tinte); stroke-width: 4; }
  text { fill: var(--tinte); font-family: var(--schrift-schild); font-weight: 700; text-anchor: middle; }
</style>
