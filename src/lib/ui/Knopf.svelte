<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

  // dunkel/blau/weiss/rand: Hauptknöpfe, filter: Umschalter mit aria-pressed, text: ohne Fläche,
  // pille: Fundort-Feld, kachel: häufige Kürzel, schalter: An/Aus
  type Art = 'dunkel' | 'blau' | 'weiss' | 'rand' | 'filter' | 'text' | 'pille' | 'kachel' | 'schalter';
  type Props = Omit<HTMLButtonAttributes & HTMLAnchorAttributes, 'children'> & {
    art?: Art;
    /** gross 64 px, normal 60 px, mittel 58 px; gilt für dunkel, blau, weiss und rand */
    groesse?: 'gross' | 'normal' | 'mittel';
    /** Zustand bei art="filter" und art="schalter" */
    aktiv?: boolean;
    children?: Snippet;
  };
  let { art = 'dunkel', groesse = 'normal', aktiv = false, href, type = 'button', class: klasse, children, ...rest }: Props = $props();
  const klassen = $derived(['knopf', art, ['dunkel', 'blau', 'weiss', 'rand'].includes(art) && `flaeche ${groesse}`, klasse]);
</script>

{#if href}
  <a {...rest} {href} class={klassen}>{@render children?.()}</a>
{:else if art === 'schalter'}
  <button {...rest} {type} class={klassen} role="switch" aria-checked={aktiv}><span class="bahn"><span class="punkt"></span></span></button>
{:else}
  <button {...rest} {type} class={klassen} aria-pressed={art === 'filter' ? aktiv : undefined}>{@render children?.()}</button>
{/if}

<style>
  .knopf {
    display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-width: 44px; min-height: 44px;
    margin: 0; padding: 0 16px; border: 0; background: transparent; color: var(--tinte); font-weight: 600;
    text-decoration: none; text-align: center; cursor: pointer;
  }
  .flaeche { padding: 0 6px; border-radius: 18px; font-size: 18px; white-space: nowrap; }
  .normal { height: 60px; }
  .mittel { height: 58px; font-size: 19px; }
  .gross { height: 64px; font-size: 21px; }
  .dunkel { background: var(--tinte); color: var(--flaeche); }
  .dunkel:disabled { background: color-mix(in srgb, var(--tinte) 58%, var(--gelbgrund)); cursor: default; }
  .blau { background: var(--blau); color: var(--flaeche); }
  .blau:disabled { background: color-mix(in srgb, var(--blau) 60%, var(--tinte)); cursor: default; }
  .weiss { background: var(--flaeche); }
  .weiss:focus-visible { outline-color: var(--flaeche); }
  /* Rand und Schrift folgen der Umgebung, damit der Knopf auch auf Blau passt */
  .rand { color: inherit; box-shadow: inset 0 0 0 2px currentColor; }
  .rand:focus-visible { outline-color: currentColor; }
  .filter { border-radius: 22px; background: var(--flaeche-2); font-size: 16px; white-space: nowrap; }
  .filter[aria-pressed='true'] { background: var(--tinte); color: var(--flaeche); }
  .text { color: var(--blau); font-size: 16px; }
  .pille {
    padding: 0 14px 0 12px; border-radius: 22px; font-size: 16px; font-weight: 500;
    background: color-mix(in srgb, var(--tinte) 10%, transparent);
  }
  .kachel {
    flex-direction: column; gap: 4px; height: 76px; padding: 0; border: 2.5px solid var(--tinte);
    border-radius: 14px; background: var(--flaeche);
  }
  .schalter { width: 64px; flex: none; padding: 0; }
  .bahn { display: flex; width: 60px; height: 34px; padding: 4px; border-radius: 17px; background: var(--offen); }
  .punkt { width: 26px; height: 26px; border-radius: 50%; background: var(--flaeche); }
  [aria-checked='true'] .bahn { justify-content: flex-end; background: var(--blau); }
</style>
