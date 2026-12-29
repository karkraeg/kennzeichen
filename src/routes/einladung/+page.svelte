<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Schild from '#lib/ui/Schild.svelte';

  let token = $state('');
  let fehler = $state('');
  let laeuft = $state(false);

  onMount(() => {
    token = location.hash.slice(1);
    if (!token) fehler = 'Hier fehlt die Einladung. Bitte den Code noch einmal scannen.';
  });

  // Erst auf Antippen: Eine Vorschau der Kamera-App soll die Einladung nicht verbrauchen.
  async function annehmen() {
    if (laeuft) return;
    await zustand.start();
    if (zustand.offen > 0 && !confirm('Auf diesem Handy ist noch nicht alles übertragen. Trotzdem wechseln?')) return;
    laeuft = true;
    fehler = '';
    try {
      const ergebnis = await zustand.einladungAnnehmen(token);
      if (ergebnis.ok) await goto('/', { replace: true });
      else fehler = ergebnis.text;
    } finally {
      laeuft = false;
    }
  }
</script>

<svelte:head><title>Mitsammeln</title></svelte:head>

<main>
  <div class="zeichen" aria-hidden="true"><Schild code="ABC" groesse="riesig" /></div>
  <h1>Mitsammeln</h1>
  <p>Du bist eingeladen, gemeinsam Kennzeichen zu sammeln.</p>
  <Knopf groesse="gross" disabled={!token || laeuft} onclick={() => void annehmen()}>Mitmachen</Knopf>
  <p role="alert" class="fehler">{fehler}</p>
</main>

<style>
  main {
    display: flex; flex-direction: column; min-height: 100dvh; background: var(--gelbgrund);
    padding: calc(min(96px, 11.4dvh) + env(safe-area-inset-top)) var(--rand) calc(24px + env(safe-area-inset-bottom));
  }
  .zeichen { display: grid; }
  h1 { margin: 36px 0 0; font: 700 52px/0.98 var(--schrift-schild); }
  p { margin: 16px 0 24px; font-size: 17px; line-height: 1.4; }
  .fehler { font-weight: 600; }
</style>
