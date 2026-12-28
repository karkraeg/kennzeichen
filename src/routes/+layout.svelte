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
  import {
    HINWEIS_AB, hinweisSchliessen, installationBeobachten, installieren, neueVersionLaden, type Installation
  } from '#lib/client/installation.ts';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';

  let { children } = $props();
  let gestartet = $state(false);

  // Die Musterseite (bis AP-10) kommt ohne Konto und Zustand aus.
  const muster = $derived(page.url.pathname === '/entwurf');
  const anmeldung = $derived(page.url.pathname === '/anmelden');

  // Unten nur auf Seiten mit Leiste: Anderswo läge der Hinweis über Knöpfen, und Neuladen träfe eine Eingabe.
  const MIT_LEISTE = new Set(['/', '/sammlung', '/erfolge', '/satzspiel']);
  let installation = $state.raw<Installation>({ neueVersion: false, weg: null });
  const hinweis = $derived.by(() => {
    if (!zustand.bereit || !zustand.konto || !MIT_LEISTE.has(page.url.pathname)) return null;
    if (installation.neueVersion) return 'version';
    return installation.weg && zustand.letzte.length >= HINWEIS_AB ? installation.weg : null;
  });

  onMount(() => {
    void zustand.start();
    gestartet = true;
    return installationBeobachten((neu) => (installation = neu));
  });

  $effect(() => {
    if (gestartet && !zustand.konto && !anmeldung && !muster) void goto('/anmelden', { replace: true });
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
    <div class="oben"><Meldung href="/anmelden">Neu anmelden, damit nichts verloren geht</Meldung></div>
  {/if}
  <div class={['seite', hinweis && 'mit-hinweis']}>{@render children()}</div>
  {#if hinweis}
    <div class="hinweis">
      {#if hinweis === 'version'}
        <Meldung art="blau" aktion={{ text: 'Laden', onclick: neueVersionLaden }}>Neue Version</Meldung>
      {:else}
        <Meldung aktion={hinweis === 'knopf' ? { text: 'Hinzufügen', onclick: () => void installieren() } : undefined}>
          {hinweis === 'ios' ? 'Zum Home-Bildschirm: erst „Teilen“, dann „Zum Home-Bildschirm“' : 'Zum Home-Bildschirm'}
        </Meldung>
        <button type="button" aria-label="Hinweis schließen" onclick={hinweisSchliessen}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
        </button>
      {/if}
    </div>
  {/if}
{/if}

<style>
  .oben { padding-top: env(safe-area-inset-top); background: var(--gelb); }
  .seite { display: contents; }
  /* 18 px: über dem Plus-Knopf der Leiste. Die Seite darunter hält den Platz frei. */
  .hinweis {
    position: fixed; z-index: 9; left: 12px; right: 12px; bottom: calc(var(--leiste) + env(safe-area-inset-bottom) + 18px);
    display: flex; overflow: hidden; border-radius: 14px; background: var(--gelb);
    box-shadow: 0 0 0 2px var(--tinte);
  }
  .hinweis :global(.meldung) { flex: 1; min-width: 0; min-height: 48px; padding: 0 14px; }
  .hinweis button { flex: none; width: 48px; border: 0; padding: 0; display: grid; place-items: center; background: transparent; cursor: pointer; }
  .mit-hinweis.mit-hinweis :global(main) { padding-bottom: calc(var(--leiste) + env(safe-area-inset-bottom) + 76px); }
  .ohne-daten {
    display: flex; flex-direction: column; justify-content: center; gap: 24px; min-height: 100dvh; padding: 24px var(--rand);
    font-size: 17px; text-align: center;
  }
</style>
