<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { satzPruefen, schildAusSatz, schildLesen, zufallsschild } from '#lib/domain/satz.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import Umschalter from '#lib/ui/Umschalter.svelte';

  let schild = $state('');
  let woerter = $state<string[]>([]);
  let eingabe = $state('');
  let fehler = $state('');
  let speicherfehler = $state(false);
  let speichert = false;
  let blatt: HTMLDialogElement;
  let liste = $state<HTMLElement>();

  const buchstaben = $derived([...schild.replace(' ', '')]);
  const pruefung = $derived(satzPruefen(schild, woerter));
  const passt = $derived(buchstaben.length > 0 && pruefung.gueltig);
  // Je Feld einzeln geprüft, damit schon fertige Wörter gelb werden.
  const richtig = $derived(buchstaben.map((b, i) => satzPruefen(b, [woerter[i] ?? '']).gueltig));
  const meldung = $derived.by(() => {
    if (speicherfehler) return 'Speichern ging nicht.';
    if (pruefung.gueltig) return 'Passt! Alle Anfangsbuchstaben stimmen.';
    const i = pruefung.fehltBei;
    return /\S\s+\S/.test(woerter[i] ?? '') ? 'Nur ein Wort je Buchstabe.' : `Hier fehlt noch ein Wort mit ${buchstaben[i]}.`;
  });

  function setzen(neu: string) {
    schild = neu;
    woerter = [...neu.replace(' ', '')].map(() => '');
    speicherfehler = false;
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

  async function behalten() {
    if (!passt || speichert) return;
    speichert = true;
    try {
      await zustand.satzBehalten(schild.split(' ')[0]!, woerter.map((w) => w.trim()).join(' '));
      zufaellig();
    } catch {
      speicherfehler = true;
    } finally {
      speichert = false;
    }
  }

  function weiter(e: KeyboardEvent, i: number) {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (i + 1 < buchstaben.length) liste?.querySelectorAll('input')[i + 1]?.focus();
    else void behalten();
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

  <div class="woerter" bind:this={liste}>
    {#key schild}
      {#each buchstaben as buchstabe, i (i)}
        <label class={{ richtig: richtig[i] }}>
          <span aria-hidden="true">{buchstabe}</span>
          <input
            bind:value={woerter[i]}
            oninput={() => (speicherfehler = false)}
            onkeydown={(e) => weiter(e, i)}
            aria-label="Wort mit {buchstabe}"
            maxlength="38"
            autocomplete="off"
            autocapitalize="off"
            enterkeyhint={i + 1 < buchstaben.length ? 'next' : 'done'}
          />
        </label>
      {/each}
    {/key}
  </div>
  <p class="meldung" aria-live="polite">{meldung}</p>
  <Knopf art="blau" groesse="mittel" class="behalten" disabled={!passt} onclick={behalten}>Satz behalten</Knopf>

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
  .woerter { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
  .woerter label {
    display: flex; flex: none; height: 58px; overflow: hidden; border: 2.5px solid var(--offen); border-radius: 14px;
    background: var(--flaeche);
  }
  .woerter label:focus-within { outline: 3px solid var(--blau); outline-offset: 2px; }
  .woerter span {
    display: grid; place-items: center; flex: none; width: 60px; font: 700 38px/1 var(--schrift-schild);
    background: color-mix(in srgb, var(--flaeche-2) 70%, var(--flaeche));
  }
  .woerter .richtig { border-color: var(--tinte); }
  .woerter .richtig span { background: var(--gelb); color: var(--auf-gelb); }
  .woerter input { flex: 1; width: 100%; min-width: 0; border: 0; outline: 0; padding: 0 14px; background: transparent; font-size: 22px; font-weight: 500; }
  .meldung { min-height: 22px; margin: 12px 0 0; font-size: 16px; font-weight: 500; color: var(--text-2); }
  main :global(.knopf.behalten) { flex: none; margin-top: 8px; }
  main :global(.knopf.behalten:disabled) { background: color-mix(in srgb, var(--text-3) 80%, var(--offen)); }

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
    .woerter { gap: 6px; margin-top: 10px; }
    .woerter label { height: 48px; }
    .woerter span { font-size: 32px; }
    .meldung { margin-top: 8px; }
    main :global(.knopf.behalten) { height: 52px; margin-top: 6px; }
  }
</style>
