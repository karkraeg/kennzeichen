<script lang="ts">
  import { goto } from '$app/navigation';
  import { einladungsToken } from '#lib/client/einladung.ts';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Scanner from '#lib/ui/Scanner.svelte';
  import Schild from '#lib/ui/Schild.svelte';

  let name = $state('');
  let kennwort = $state('');
  let fehler = $state('');
  let laeuft = $state(false);
  let scannt = $state(false);

  function gescannt(text: string): boolean {
    const token = einladungsToken(text, location.origin);
    if (!token) return false;
    scannt = false;
    void zustand.einladungAnnehmen(token).then(async (ergebnis) => {
      if (ergebnis.ok) await goto('/', { replace: true });
      else fehler = ergebnis.text;
    });
    return true;
  }

  function ohneKamera() {
    scannt = false;
    fehler = 'Die Kamera geht nicht. Bitte erlaube sie oder melde dich mit Name und Kennwort an.';
  }

  async function anmelden(e: SubmitEvent) {
    e.preventDefault();
    if (laeuft) return;
    fehler = '';
    if (name.trim().length < 2 || !kennwort) {
      fehler = 'Bitte Name und Kennwort eingeben.';
      return;
    }
    laeuft = true;
    try {
      const ergebnis = await zustand.anmelden(name.trim(), kennwort);
      if (ergebnis.ok) await goto('/', { replace: true });
      else fehler = ergebnis.text;
    } finally {
      laeuft = false;
    }
  }
</script>

<svelte:head><title>Anmelden</title></svelte:head>

<main>
  <div class="zeichen" aria-hidden="true"><Schild code="ABC" groesse="riesig" /></div>
  <h1>Kennzeichen sammeln</h1>
  <form onsubmit={anmelden} novalidate>
    <label>Name<input bind:value={name} name="name" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="40" /></label>
    <label>Kennwort<input bind:value={kennwort} name="kennwort" type="password" autocomplete="current-password" maxlength="200" /></label>
    <Knopf type="submit" groesse="gross" class="los" disabled={laeuft}>Anmelden</Knopf>
  </form>
  <p role="alert" class="fehler">{fehler}</p>
  {#if scannt}<Scanner gefunden={gescannt} fehlt={ohneKamera} />{/if}
  <Knopf art="rand" class="scannen" onclick={() => { fehler = ''; scannt = !scannt; }}>{scannt ? 'Abbrechen' : 'Einladung scannen'}</Knopf>
  <p>Danach bleibt dieses Handy angemeldet.</p>
</main>

<style>
  main {
    display: flex; flex-direction: column; min-height: 100dvh; background: var(--gelbgrund);
    padding: calc(min(96px, 11.4dvh) + env(safe-area-inset-top)) var(--rand) calc(24px + env(safe-area-inset-bottom));
  }
  .zeichen { display: grid; }
  h1 { max-width: 7em; margin: 36px 0 0; font: 700 52px/0.98 var(--schrift-schild); }
  form { display: flex; flex-direction: column; gap: 16px; margin-top: 32px; }
  label { display: flex; flex-direction: column; gap: 6px; font-size: 16px; font-weight: 600; }
  input { width: 100%; height: 58px; padding: 0 16px; border: 2.5px solid var(--tinte); border-radius: 14px; background: var(--flaeche); font-size: 20px; font-weight: 500; }
  form :global(.knopf.los) { margin-top: 8px; }
  p { margin: 16px 0 0; font-size: 16px; line-height: 1.4; }
  .fehler { font-weight: 600; }
  .fehler:empty { margin: 0; }
  main :global(.knopf.scannen) { margin-top: 16px; }
</style>
