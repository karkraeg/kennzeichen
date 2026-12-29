<script lang="ts">
  import { flushSync, onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { spiele, type Spiel } from '#lib/client/spiele.svelte.ts';
  import { zustand, type Treffer } from '#lib/client/zustand.svelte.ts';
  import { eingabeBereinigen, naechsteBuchstaben, vorschlaege } from '#lib/domain/suche.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';
  import Schild from '#lib/ui/Schild.svelte';
  import Tastatur from '#lib/ui/Tastatur.svelte';
  import { kreisname } from './kreisname.ts';
  import Spielrunde from './Spielrunde.svelte';
  import TrefferAnsicht from './Treffer.svelte';

  /** Gegen Doppeltippen, siehe docs/06-ui.md */
  const SPERRE_MS = 600;
  /** Darunter rückt alles zusammen, damit die Tastatur darunter passt */
  const KNAPP_PX = 700;

  let feld = $state<HTMLInputElement>();
  let eingabe = $state('');
  let treffer = $state.raw<Treffer | null>(null);
  let gesperrt = $state(false);
  /** Spiele, die vor der Treffer-Ansicht noch laufen */
  let runde = $state.raw<readonly Spiel[]>([]);
  let knapp = $state(false);
  let ansage = $state('');
  let fehler = $state(false);
  let laeuft = false;
  let uhr: ReturnType<typeof setTimeout> | undefined;

  const stammdaten = $derived(zustand.stammdaten!);
  const zaehler = $derived(zustand.auswertung?.zaehler ?? {});
  const liste = $derived(vorschlaege(eingabe, stammdaten.kuerzel, zaehler));
  const moeglich = $derived(naechsteBuchstaben(eingabe, stammdaten.kuerzel));
  const genau = $derived(liste.find((v) => v.kuerzel.code === eingabe)?.kuerzel);

  // die vier mit dem höchsten Zähler, bei Gleichstand das zuletzt gesehene zuerst
  const haeufig = $derived.by(() => {
    const namen = new Map(stammdaten.kuerzel.map((k) => [k.code, k.name]));
    // `letzte` ist neueste zuerst und das Sortieren stabil
    const codes = [...new Set(zustand.letzte.map((s) => s.code))].sort((a, b) => (zaehler[b] ?? 0) - (zaehler[a] ?? 0));
    return codes.length < 4 ? [] : codes.slice(0, 4).map((code) => ({ code, name: namen.get(code), n: zaehler[code] ?? 0 }));
  });

  const ort = $derived.by(() => {
    const stand = zustand.fundort;
    if (stand === 'aus') return null;
    if (stand === 'sucht') return { text: 'Ort wird gesucht' };
    if (stand === 'verweigert') return { text: 'Ort nicht erlaubt' };
    if (stand === 'ohne') return { text: 'Ohne Ort', auslassen: false };
    const name = kreisname(stand, stammdaten.kreise);
    return name ? { text: `Ort: ${name}`, auslassen: true } : { text: 'Ort wird gesucht' };
  });

  function sperren() {
    gesperrt = true;
    clearTimeout(uhr);
    uhr = setTimeout(() => (gesperrt = false), SPERRE_MS);
  }

  // Das Feld ist bewusst nicht an `eingabe` gebunden: Wird es beim Tippen überschrieben, verdoppeln Tastaturen
  // mit Autokorrektur Zeichen. Ersetzt wird nur Ungültiges, groß schreibt das CSS.
  function tippen(e: Event) {
    const f = e.currentTarget as HTMLInputElement;
    eingabe = eingabeBereinigen(f.value);
    fehler = false;
    if (f.value.toUpperCase() !== eingabe) f.value = eingabe;
  }

  function setzen(text: string) {
    eingabe = eingabeBereinigen(text);
    fehler = false;
    if (feld) feld.value = eingabe;
    feld?.focus();
  }

  async function speichern(code: string, mitSpielen = true) {
    if (laeuft) return;
    laeuft = true;
    fehler = false;
    try {
      const t = await zustand.eintragen(code);
      sperren();
      eingabe = '';
      runde = mitSpielen ? spiele.an : [];
      treffer = t;
    } catch {
      fehler = true;
    } finally {
      laeuft = false;
    }
  }

  /** Ein doppelt getipptes „Nächstes“ träfe sonst eine Kachel */
  function nochmalZaehlen(code: string) {
    if (!gesperrt) void speichern(code);
  }

  function absenden(e: SubmitEvent) {
    e.preventDefault();
    if (genau) void speichern(genau.code);
  }

  function naechstes() {
    treffer = null;
    ansage = '';
    sperren();
    flushSync();
    feld?.focus();
  }

  async function ruecknehmen() {
    if (!treffer) return;
    await zustand.loeschen(treffer.sichtung.id);
    naechstes();
    ansage = 'Eintrag zurückgenommen.';
  }

  /** Fokus im Feld lassen, wenn neben das Feld getippt wird */
  const behalteFokus = (e: MouseEvent) => e.preventDefault();

  onMount(() => {
    const abmelden = zustand.eingabeseite();
    const sicht = window.visualViewport;
    const messen = () => {
      const jetzt = (sicht?.height ?? window.innerHeight) < KNAPP_PX;
      if (jetzt && !knapp) window.scrollTo(0, 0);
      knapp = jetzt;
    };
    messen();
    sicht?.addEventListener('resize', messen);

    // „Nochmal gesehen“ im Steckbrief: goto('/eintragen', { state: { nochmal: code } })
    const nochmal = (page.state as { nochmal?: unknown }).nochmal;
    if (typeof nochmal === 'string') {
      void tick().then(() => {
        // damit Neuladen nicht noch einmal zählt
        void goto('', { state: {}, shallow: true, replace: true });
        // Aus dem Steckbrief ist der Ort schon bekannt, da gibt es nichts zu raten.
        return speichern(nochmal, false);
      });
    } else feld?.focus();

    return () => {
      sicht?.removeEventListener('resize', messen);
      clearTimeout(uhr);
      abmelden();
    };
  });
</script>

<svelte:head><title>Was siehst du?</title></svelte:head>

<p class="nur-vorlesen" aria-live="polite">{ansage}</p>

{#if treffer && runde.length}
  <Spielrunde code={treffer.sichtung.code} {stammdaten} spiele={runde} onFertig={() => (runde = [])} />
{:else if treffer}
  <TrefferAnsicht {treffer} {stammdaten} {gesperrt} onNaechstes={naechstes} onRueckgaengig={() => void ruecknehmen()} onAnsage={(t) => (ansage = t)} />
{:else}
  <main class={{ knapp, gesperrt }}>
    <div class="kopf"><Kopf titel="Was siehst du?" schliessen="/" /></div>

    <form onsubmit={absenden} novalidate>
      <label class="feld">
        <span class="nur-vorlesen">Kennzeichen, ein bis drei Buchstaben</span>
        <Schild groesse="eingabe">
          <input
            bind:this={feld}
            oninput={tippen}
            type="text"
            inputmode="none"
            placeholder="ABC"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="characters"
            spellcheck="false"
          />
        </Schild>
      </label>

      <div class="vorschlaege">
        {#each liste as v (v.kuerzel.code)}
          <button type="button" class="vorschlag" onmousedown={behalteFokus} onclick={() => setzen(v.kuerzel.code)}>
            <span class="code">{v.kuerzel.code}</span>
            <span class="wo">{#if spiele.verdeckt}<strong>?</strong>{:else}<strong>{v.kuerzel.name}</strong><span>{v.kuerzel.land}</span>{/if}</span>
            <span class="stand">{v.zaehler ? `${v.zaehler}×` : 'neu'}</span>
          </button>
        {:else}
          {#if eingabe}
            <p role="status">Dieses Kennzeichen gibt es nicht.</p>
          {:else if haeufig.length}
            <div class="haeufig">
              <h2>Oft gesehen: ein Tipp zählt weiter</h2>
              <div class="vier">
                {#each haeufig as k (k.code)}
                  <Knopf art="kachel" onmousedown={behalteFokus} onclick={() => nochmalZaehlen(k.code)}>
                    <span class="kc">{k.code}</span><span class="kn">{k.n}×</span><span class="nur-vorlesen">{k.name} noch einmal zählen</span>
                  </Knopf>
                {/each}
              </div>
            </div>
          {/if}
        {/each}
      </div>

      <Knopf type="submit" groesse="gross" class="gesehen" disabled={!genau} onmousedown={behalteFokus}>
        {genau ? `${genau.code} gesehen` : 'Kennzeichen fehlt noch'}
      </Knopf>
    </form>

    {#if fehler}
      <div class="fehler"><Meldung art="feld">Das konnte nicht gespeichert werden.</Meldung></div>
    {/if}

    {#if ort}
      <div class="ort">
        <Knopf art="pille" disabled={ort.auslassen === undefined} onmousedown={behalteFokus} onclick={() => zustand.fundortAuslassen(ort.auslassen!)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z" /><circle cx="12" cy="9" r="2.500" /></svg>
          {ort.text}
          {#if ort.auslassen}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.500" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
            <span class="nur-vorlesen">weglassen</span>
          {:else if ort.auslassen === false}
            <span class="nur-vorlesen">, wieder zuschalten</span>
          {/if}
        </Knopf>
      </div>
    {/if}

    <div class="unten">
      <Tastatur {moeglich} loeschbar={!!eingabe} onTaste={(b) => setzen(eingabe + b)} onLoeschen={() => setzen(eingabe.slice(0, -1))} />
    </div>
  </main>
{/if}

<style>
  .nur-vorlesen { position: absolute; width: 1px; height: 1px; margin: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  main {
    display: flex; flex-direction: column; min-height: 100dvh; background: var(--gelbgrund);
    padding: 0 var(--rand);
    padding-top: calc(12px + env(safe-area-inset-top));
  }
  form { display: flex; flex-direction: column; }
  .feld { display: grid; margin-top: 8px; }
  input {
    flex: 1; width: 100%; min-width: 0; border: 0; outline: 0; padding: 0; background: transparent; text-align: center;
    font: 600 114px/1 var(--schrift-schild); letter-spacing: 0.04em; text-transform: uppercase; color: var(--tinte);
  }
  input::placeholder { color: color-mix(in srgb, var(--text-3) 75%, var(--flaeche)); }
  /* Platz für mindestens zwei Zeilen, damit der Knopf beim Tippen nicht springt */
  .vorschlaege { display: flex; flex-direction: column; min-height: 122px; margin-top: 16px; }
  .vorschlag {
    display: flex; align-items: center; gap: 12px; min-height: 58px; padding: 6px 4px; border: 0;
    border-bottom: 1.5px solid color-mix(in srgb, var(--tinte) 18%, transparent); background: transparent; text-align: left; cursor: pointer;
  }
  .code { width: 58px; font: 600 27px/1 var(--schrift-schild); }
  .wo { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 14px; }
  .wo strong { font-size: 17px; font-weight: 600; }
  .wo > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .stand { font-size: 15px; font-weight: 600; }
  .vorschlaege p { margin: 14px 4px; font-size: 17px; line-height: 1.4; }
  form :global(.knopf.gesehen) { margin-top: 12px; }
  /* Unsichtbar, solange nichts passt. Der Platz bleibt, damit nichts springt. */
  form :global(.knopf.gesehen:disabled) { opacity: 0; }
  .fehler { margin-top: 10px; }
  .fehler :global(.meldung) { background: var(--flaeche); }
  .ort { display: flex; margin-top: 10px; }
  .ort :global(.knopf:disabled) { cursor: default; }
  /* Bleibt unten stehen, auch wenn die Seite höher ist als der Schirm */
  .unten {
    position: sticky; bottom: 0; margin: auto calc(-1 * var(--rand)) 0; padding: 10px 4px calc(10px + env(safe-area-inset-bottom));
    background: var(--gelbgrund);
  }
  .haeufig { display: flex; flex-direction: column; gap: 10px; margin-top: 14px; }
  h2 { margin: 0; font-size: 16px; font-weight: 600; }
  .vier { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .kc { font: 600 30px/1 var(--schrift-schild); }
  .kn { font-size: 14px; font-weight: 500; }
  .gesperrt :global(.knopf.kachel), .gesperrt .unten { pointer-events: none; }

  /* Niedriger Schirm: Feld, drei Vorschläge, Knopf und Ort in rund 330 px, darunter die Tastatur */
  .knapp { position: relative; padding-top: calc(8px + env(safe-area-inset-top)); }
  .knapp .kopf { position: absolute; z-index: 1; right: 12px; top: calc(22px + env(safe-area-inset-top)); }
  .kopf :global(h1) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .knapp .feld { margin: 0 46px 0 0; }
  .knapp :global(.schild.eingabe) { height: 72px; }
  .knapp :global(.schild.eingabe .streifen) { width: 30px; padding-bottom: 6px; font-size: 16px; }
  .knapp input { font-size: 58px; }
  .knapp .vorschlaege { min-height: 88px; margin-top: 4px; }
  .knapp .vorschlag { min-height: 44px; padding: 2px 4px; line-height: 1.15; }
  .knapp .vorschlaege p { margin: 10px 4px; }
  .knapp form :global(.knopf.gesehen) { height: 52px; margin-top: 6px; }
  .knapp .ort { margin-top: 6px; }
</style>
