<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Stufe } from '#lib/domain/typen.ts';

  // mini: Mehr, klein: Karte und Steckbrief, raster: Sammlung, gross: Steckbrief,
  // riesig: Anmelden, treffer: Treffer, eingabe: Eintragen (Eingabefeld als Inhalt)
  type Groesse = 'mini' | 'klein' | 'raster' | 'gross' | 'riesig' | 'treffer' | 'eingabe';
  type Props = { code?: string; groesse?: Groesse; offen?: boolean; stufe?: Stufe; children?: Snippet };
  let { code = '', groesse = 'klein', offen = false, stufe, children }: Props = $props();
  const mitD = $derived(groesse === 'treffer' || groesse === 'eingabe');
</script>

<span class={['schild', groesse, offen ? 'offen' : 'hell']}>
  <span class="streifen" style:background={!offen && stufe ? `var(--stufe-${stufe})` : undefined} aria-hidden="true">{mitD ? 'D' : ''}</span>
  {#if children}{@render children()}{:else}<span class="code">{code}</span>{/if}
</span>

<style>
  .schild {
    --rahmen: 2px; --rundung: 7px; --streifen: 10px; --innen: 8px; --breite: 32px; --groesse: 30px;
    display: inline-flex; flex: none; height: 44px; overflow: hidden; background: var(--flaeche); color: var(--tinte);
    border: var(--rahmen) solid var(--tinte); border-radius: var(--rundung);
  }
  .streifen { flex: none; width: var(--streifen); background: var(--blau); }
  .code {
    display: grid; place-items: center; padding: 0 var(--innen); min-width: calc(var(--breite) + 2 * var(--innen));
    font: 600 var(--groesse)/1 var(--schrift-schild); letter-spacing: 0.03em; white-space: nowrap;
  }
  /* min-width in den Mockups zählt ohne Innenabstand */
  .mini { --rundung: 6px; --streifen: 9px; --innen: 7px; --breite: 27px; --groesse: 26px; height: 38px; }
  .gross { --rahmen: 4px; --rundung: 14px; --streifen: 20px; --innen: 16px; --breite: 61px; --groesse: 58px; height: 84px; }
  .riesig { --rahmen: 6px; --rundung: 20px; --streifen: 29px; --innen: 24px; --breite: 88px; --groesse: 84px; height: 122px; }
  .raster { --rahmen: 2.5px; --rundung: 10px; --streifen: 14px; --innen: 0px; --breite: 0px; --groesse: 40px; display: flex; height: 62px; }
  .raster .code { flex: 1; }
  .offen { border-style: dashed; border-color: var(--offen); background: transparent; color: var(--text-3); }
  .offen .streifen { background: transparent; }
  .treffer, .eingabe { --streifen: 42px; --rahmen: 4px; --rundung: 18px; display: flex; height: 148px; }
  .treffer .streifen, .eingabe .streifen {
    display: flex; align-items: flex-end; justify-content: center; padding-bottom: 12px;
    color: #fff; font: 600 22px/1 var(--schrift-schild);
  }
  /* Das Feld selbst wird abgeschnitten, deshalb trägt das Schild den Fokusrahmen */
  .eingabe:focus-within { outline: 3px solid var(--blau); outline-offset: 2px; }
  .treffer {
    --streifen: 38px; --rahmen: 0px; --groesse: 112px; width: 300px; height: 132px;
    transform: rotate(-4deg); animation: einrasten 200ms ease-out;
  }
  .treffer .streifen { background: var(--stufe-3); font-size: 20px; }
  .treffer .code { flex: 1; letter-spacing: 0.04em; }
  @keyframes einrasten { from { transform: rotate(0) scale(1.15); } }
</style>
