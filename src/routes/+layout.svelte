<script lang="ts">
  import '@fontsource/barlow/latin-400.css';
  import '@fontsource/barlow/latin-500.css';
  import '@fontsource/barlow/latin-600.css';
  import '@fontsource/barlow-condensed/latin-500.css';
  import '@fontsource/barlow-condensed/latin-600.css';
  import '@fontsource/barlow-condensed/latin-700.css';
  import '#lib/ui/tokens.css';
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';

  let { children } = $props();
  let gestartet = $state(false);

  // Die Musterseite (bis AP-10) kommt ohne Konto und Zustand aus.
  const muster = $derived(page.url.pathname === '/entwurf');
  const anmeldung = $derived(page.url.pathname === '/anmelden');

  onMount(() => {
    void zustand.start();
    gestartet = true;
  });

  $effect(() => {
    if (gestartet && !zustand.konto && !anmeldung && !muster) void goto('/anmelden', { replaceState: true });
  });
</script>

{#if anmeldung || muster}
  {@render children()}
{:else if zustand.fehler}
  <main class="ohne-daten">
    <p role="alert">
      {zustand.fehler === 'daten' ? 'Für den ersten Start braucht die App einmal Netz.' : 'Die App kann auf diesem Gerät nicht speichern.'}
    </p>
    <Knopf groesse="gross" onclick={() => void zustand.start()}>Nochmal versuchen</Knopf>
  </main>
{:else if zustand.bereit && zustand.konto}
  {#if zustand.anmeldungNoetig}
    <Meldung href="/anmelden">Neu anmelden, damit nichts verloren geht</Meldung>
  {/if}
  {@render children()}
{/if}

<style>
  .ohne-daten {
    display: flex; flex-direction: column; justify-content: center; gap: 24px; min-height: 100dvh; padding: 24px var(--rand);
    font-size: 17px; text-align: center;
  }
</style>
