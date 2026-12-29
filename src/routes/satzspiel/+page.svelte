<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { schildAusSatz, schildLesen, zufallsschild } from '#lib/domain/satz.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import SatzBauen from '#lib/ui/SatzBauen.svelte';
  import Umschalter from '#lib/ui/Umschalter.svelte';

  let schild = $state('');
  /** zählt jedes neue Schild, damit die Felder auch bei gleichen Buchstaben leer beginnen */
  let runde = $state(0);
  let eingabe = $state('');
  let fehler = $state('');
  let blatt: HTMLDialogElement;

  function setzen(neu: string) {
    schild = neu;
    runde++;
  }

  /** `code`: nur dieses Kürzel (Aufruf vom Steckbrief). */
  function zufaellig(code?: string) {
    const alle = zustand.stammdaten!.kuerzel;
    const auswahl = code ? alle.filter((k) => k.code === code) : alle;
    setzen(zufallsschild(auswahl, Object.keys(zustand.auswertung!.zaehler), Math.random));
  }

  const parameter = $derived(page.url.searchParams.get('k'));
  $effect(() => {
    const k = parameter;
    untrack(() => {
      if (k === null) return zufaellig();
      if (zustand.stammdaten!.kuerzel.some((x) => x.code === k)) zufaellig(k);
      else void goto('/', { replace: true });
    });
  });

  function oeffnen() {
    eingabe = '';
    fehler = '';
    blatt.showModal();
  }

  function uebernehmen(e: SubmitEvent) {
    e.preventDefault();
    const gelesen = schildLesen(eingabe);
    if (!gelesen) fehler = 'Schreib es so: OS KA';
    else if (!zustand.stammdaten!.kuerzel.some((k) => k.code === gelesen.split(' ')[0])) fehler = 'Dieses Kennzeichen gibt es nicht.';
    else {
      setzen(gelesen);
      blatt.close();
    }
  }

  function loeschen(id: string, text: string) {
    if (confirm(`„${text}“ löschen?`)) void zustand.satzLoeschen(id);
  }
</script>

<svelte:head><title>Satzspiel</title></svelte:head>

<main>
  <Kopf titel="Satzspiel">
    {#snippet aktion()}<Knopf art="filter" onclick={oeffnen}>Neues Schild</Knopf>{/snippet}
  </Kopf>
  <Umschalter aktiv="satz" />
  <p class="erklaerung">Ein Wort für jeden Buchstaben auf dem Schild.</p>

  {#key runde}
    <SatzBauen {schild} onBehalten={() => zufaellig()} />
  {/key}

  {#if zustand.saetze.length}
    <h2>Schon gebaut</h2>
    <ul>
      {#each zustand.saetze as satz (satz.id)}
        <li>
          <span class="kurz">{schildAusSatz(satz.code, satz.text)}</span>
          <span class="satz">{satz.text}</span>
          <button type="button" aria-label="Satz „{satz.text}“ löschen" onclick={() => loeschen(satz.id, satz.text)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</main>
<Leiste aktiv="spiele" />

<!-- Das Blatt selbst bekommt den Fokus, damit die Tastatur nicht sofort „Zufällig“ verdeckt -->
<!-- svelte-ignore a11y_autofocus -->
<dialog bind:this={blatt} autofocus tabindex="-1" aria-labelledby="blatt-titel">
  <div class="blattkopf">
    <h2 id="blatt-titel">Neues Schild</h2>
    <Knopf art="text" onclick={() => blatt.close()}>Abbrechen</Knopf>
  </div>
  <form onsubmit={uebernehmen} novalidate>
    <label for="vom-schild">Buchstaben vom Schild</label>
    <input
      id="vom-schild"
      bind:value={eingabe}
      oninput={() => (fehler = '')}
      placeholder="OS KA"
      maxlength="16"
      autocomplete="off"
      autocapitalize="characters"
      spellcheck="false"
      aria-describedby="schildfehler"
      aria-invalid={fehler ? true : undefined}
    />
    <p id="schildfehler" role="alert">{fehler}</p>
    <Knopf type="submit" groesse="mittel">Übernehmen</Knopf>
  </form>
  <Knopf
    art="filter"
    onclick={() => {
      zufaellig();
      blatt.close();
    }}>Zufällig</Knopf>
</dialog>

<style>
  main { display: flex; flex-direction: column; padding: calc(28px + env(safe-area-inset-top)) var(--rand) calc(var(--leiste) + env(safe-area-inset-bottom) + 24px); }
  .erklaerung { margin: 8px 0 0; font-size: 17px; line-height: 1.4; color: var(--text-2); }
  h2 { margin: 0; font: 700 25px/1.1 var(--schrift-schild); }
  main > h2 { margin: 22px 0 2px; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 14px; min-height: 52px; border-bottom: 1.5px solid var(--flaeche-2); }
  .kurz { flex: none; min-width: 58px; font: 600 22px/1 var(--schrift-schild); white-space: nowrap; }
  .satz { flex: 1; min-width: 0; padding: 6px 0; font-size: 17px; font-weight: 500; line-height: 1.25; overflow-wrap: anywhere; }
  li button {
    display: grid; place-items: center; flex: none; width: 44px; height: 44px; margin: 0 -12px 0 -8px; padding: 0;
    border: 0; background: transparent; color: var(--text-3); cursor: pointer;
  }

  dialog {
    position: fixed; inset: auto 0 0; width: 100%; max-width: 480px; max-height: 100dvh; margin: 0 auto; border: 0;
    border-radius: 22px 22px 0 0; padding: 16px var(--rand) calc(20px + env(safe-area-inset-bottom));
    background: var(--grund); color: var(--tinte);
  }
  dialog[open] { display: flex; flex-direction: column; gap: 12px; }
  dialog:focus { outline: 0; }
  dialog::backdrop { background: color-mix(in srgb, var(--tinte) 55%, transparent); }
  .blattkopf { display: flex; justify-content: space-between; align-items: center; }
  form { display: flex; flex-direction: column; gap: 8px; }
  form label { font-size: 16px; font-weight: 600; }
  form input {
    width: 100%; height: 64px; border: 2.5px solid var(--tinte); border-radius: 14px; padding: 0 14px;
    background: var(--flaeche); font: 600 34px/1 var(--schrift-schild); text-transform: uppercase;
  }
  form input::placeholder { color: var(--offen); }
  #schildfehler { min-height: 20px; margin: 0; font-size: 15px; font-weight: 600; color: var(--warnrot); }

  /* Niedrige Bildschirme: auch fünf Buchstaben samt Knopf bleiben über der Leiste */
  @media (max-height: 700px) {
    main { padding-top: calc(14px + env(safe-area-inset-top)); }
    .erklaerung { font-size: 15px; }
  }
</style>
