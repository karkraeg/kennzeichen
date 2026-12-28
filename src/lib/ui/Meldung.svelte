<script lang="ts">
  import type { Snippet } from 'svelte';

  // gelb: schmale Zeile oben, blau: schmale Zeile über der Leiste,
  // feld: gelbes Feld (leere Karte), erfolg: gelbe Zeile mit Zeichen (Treffer)
  type Props = {
    art?: 'gelb' | 'blau' | 'feld' | 'erfolg';
    /** macht die ganze Meldung zum Link */
    href?: string;
    aktion?: { text: string; onclick: () => void };
    zeichen?: Snippet;
    children: Snippet;
  };
  let { art = 'gelb', href, aktion, zeichen, children }: Props = $props();
</script>

{#snippet inhalt()}
  {@render zeichen?.()}
  <span class="text">{@render children()}</span>
{/snippet}

{#if href}
  <a class="meldung {art}" {href}>
    {@render inhalt()}
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.500 4l6 6-6 6" /></svg>
  </a>
{:else}
  <div class="meldung {art}" role="status">
    {@render inhalt()}
    {#if aktion}<button type="button" onclick={aktion.onclick}>{aktion.text}</button>{/if}
  </div>
{/if}

<style>
  .meldung {
    display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 0 var(--rand);
    background: var(--gelb); color: var(--auf-gelb); font-size: 15px; font-weight: 600; line-height: 1.35; text-decoration: none;
  }
  .text { flex: 1; min-width: 0; padding: 6px 0; }
  .blau { background: var(--blau); color: var(--flaeche); }
  .feld { min-height: 70px; padding: 12px 14px; border-radius: 18px; font-size: 17px; }
  .erfolg { min-height: 56px; padding: 6px 14px; border-radius: 14px; font-size: 17px; }
  button {
    min-width: 44px; height: 44px; padding: 0 8px; border: 0; background: transparent; color: inherit;
    font-weight: 700; text-decoration: underline; cursor: pointer;
  }
  .blau :focus-visible { outline-color: var(--flaeche); }
</style>
