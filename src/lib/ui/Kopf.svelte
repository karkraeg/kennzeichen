<script lang="ts">
  import type { Snippet } from 'svelte';

  type Props = {
    titel?: string;
    /** Ziel des Zurück-Pfeils links */
    zurueck?: string;
    zurueckText?: string;
    /** Ziel des Schließen-Kreuzes rechts */
    schliessen?: string;
    /** Rechts neben dem Titel, z. B. ein Knopf */
    aktion?: Snippet;
  };
  let { titel, zurueck, zurueckText = 'Zurück zur Karte', schliessen, aktion }: Props = $props();
</script>

<header class={{ 'mit-zurueck': zurueck }}>
  {#if zurueck}
    <a href={zurueck} aria-label={zurueckText}>
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4l-8 8 8 8" /></svg>
    </a>
  {/if}
  {#if titel}<h1 class={{ gross: !zurueck && !schliessen }} tabindex="-1">{titel}</h1>{/if}
  {#if schliessen}
    <a class="ende" href={schliessen} aria-label="Schließen">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
    </a>
  {:else if aktion}
    <div class="ende">{@render aktion()}</div>
  {/if}
</header>

<style>
  header { display: flex; align-items: center; gap: 4px; min-height: 44px; }
  .mit-zurueck { margin-left: -10px; }
  h1 { margin: 0; font: 700 34px/1 var(--schrift-schild); }
  .gross { font-size: 44px; }
  a { flex: none; width: 44px; height: 44px; display: grid; place-items: center; color: var(--tinte); }
  .ende { margin-left: auto; }
</style>
