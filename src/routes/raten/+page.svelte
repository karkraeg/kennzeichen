<script lang="ts">
  import { tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { indexieren } from '#lib/domain/auswertung.ts';
  import { ortRichtig } from '#lib/domain/raten.ts';
  import { eingabeBereinigen } from '#lib/domain/suche.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import Schild from '#lib/ui/Schild.svelte';
  import Umschalter from '#lib/ui/Umschalter.svelte';
  import { kreiseMitLand } from '../steckbrief/namen.ts';

  let eingabe = $state('');
  let tipp = $state('');
  let ergebnis = $state<'offen' | 'daneben' | 'richtig' | 'aufgedeckt'>('offen');
  let kennFeld = $state<HTMLInputElement>();
  let tippFeld = $state<HTMLInputElement>();

  const index = $derived(indexieren(zustand.stammdaten!));
  const kuerzel = $derived(index.kuerzel.get(eingabe));
  const kreise = $derived(kuerzel?.kreise.map((ags) => index.kreise.get(ags)!) ?? []);
  const gelöst = $derived(ergebnis === 'richtig' || ergebnis === 'aufgedeckt');

  function setzen(code: string) {
    eingabe = code;
    tipp = '';
    ergebnis = 'offen';
  }

  // Wie beim Eintragen: Das Feld wird nur bei Ungültigem überschrieben, sonst verdoppeln manche Tastaturen Zeichen.
  function tippen(e: Event) {
    const f = e.currentTarget as HTMLInputElement;
    setzen(eingabeBereinigen(f.value));
    if (f.value.toUpperCase() !== eingabe) f.value = eingabe;
  }

  function pruefen(e: SubmitEvent) {
    e.preventDefault();
    if (!kuerzel || !tipp.trim()) return;
    const richtig = ortRichtig(tipp, [kuerzel.name, kuerzel.herleitung, ...kreise.map((k) => k.name)]);
    ergebnis = richtig ? 'richtig' : 'daneben';
  }

  async function weiter(code = '') {
    setzen(code);
    await tick();
    if (kennFeld) kennFeld.value = code;
    (code ? tippFeld : kennFeld)?.focus();
  }

  function zufaellig() {
    const alle = zustand.stammdaten!.kuerzel;
    void weiter(alle[Math.floor(Math.random() * alle.length)]!.code);
  }
</script>

<svelte:head><title>Ratespiel</title></svelte:head>

<main>
  <Kopf titel="Ratespiel">
    {#snippet aktion()}<Knopf art="filter" onclick={zufaellig}>Zufällig</Knopf>{/snippet}
  </Kopf>
  <Umschalter aktiv="raten" />

  <label class="schildfeld">
    <span class="nur-vorlesen">Kennzeichen, ein bis drei Buchstaben</span>
    <Schild groesse="eingabe">
      <input bind:this={kennFeld} oninput={tippen} type="text" placeholder="ABC" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next"
        onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tippFeld?.focus(); } }} />
    </Schild>
  </label>

  {#if !kuerzel}
    <p class="hinweis" role="status">{eingabe.length === 3 ? 'Dieses Kennzeichen gibt es nicht.' : 'Tipp ein Kennzeichen ein. Woher kommt es?'}</p>
  {:else if !gelöst}
    <form onsubmit={pruefen} novalidate>
      <label for="ort">Wo gehört {kuerzel.code} hin?</label>
      <input id="ort" bind:this={tippFeld} bind:value={tipp} oninput={() => (ergebnis = 'offen')} autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="done" placeholder="Stadt oder Kreis" />
      <p class="meldung" role="status">{ergebnis === 'daneben' ? 'Das ist es nicht. Noch ein Versuch?' : ''}</p>
      <div class="paar">
        <Knopf art="rand" onclick={() => (ergebnis = 'aufgedeckt')}>Aufdecken</Knopf>
        <Knopf type="submit" disabled={!tipp.trim()}>Prüfen</Knopf>
      </div>
    </form>
  {:else}
    <div class="loesung" role="status">
      <p>{ergebnis === 'richtig' ? 'Richtig!' : 'Die Lösung:'}</p>
      <h2>{kuerzel.name}</h2>
      <p>{kreiseMitLand(kreise)}</p>
      {#if kuerzel.herleitung !== kuerzel.name}<p>{kuerzel.code} steht für {kuerzel.herleitung}.</p>{/if}
    </div>
    <div class="paar">
      <Knopf art="rand" href="/steckbrief?k={encodeURIComponent(kuerzel.code)}">Steckbrief</Knopf>
      <Knopf onclick={() => void weiter()}>Nächstes</Knopf>
    </div>
    <Knopf art="text" onclick={() => void goto('/eintragen', { state: { nochmal: kuerzel!.code } })}>{kuerzel.code} gerade gesehen: eintragen</Knopf>
  {/if}
</main>
<Leiste aktiv="spiele" />

<style>
  .nur-vorlesen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  main { display: flex; flex-direction: column; padding: calc(28px + env(safe-area-inset-top)) var(--rand) calc(var(--leiste) + env(safe-area-inset-bottom) + 24px); }
  .schildfeld { display: grid; margin-top: 16px; }
  .schildfeld input {
    flex: 1; width: 100%; min-width: 0; border: 0; outline: 0; padding: 0; background: transparent; text-align: center;
    font: 600 96px/1 var(--schrift-schild); letter-spacing: 0.04em; text-transform: uppercase; color: var(--tinte);
  }
  .schildfeld input::placeholder { color: color-mix(in srgb, var(--text-3) 75%, var(--flaeche)); }
  .hinweis { margin: 16px 0 0; font-size: 17px; color: var(--text-2); }
  form { display: flex; flex-direction: column; margin-top: 16px; }
  form label { font-size: 17px; font-weight: 600; }
  form input { width: 100%; height: 58px; margin-top: 8px; padding: 0 16px; border: 2.5px solid var(--tinte); border-radius: 14px; background: var(--flaeche); font-size: 20px; font-weight: 500; }
  .meldung { min-height: 24px; margin: 8px 0; font-size: 16px; font-weight: 600; }
  .paar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 4px; }
  .loesung { margin: 16px 0 12px; padding: 16px; border-radius: 20px; background: var(--flaeche); }
  .loesung p { margin: 0; font-size: 17px; line-height: 1.4; }
  h2 { margin: 6px 0; font: 700 40px/1.05 var(--schrift-schild); overflow-wrap: anywhere; hyphens: auto; }
</style>
