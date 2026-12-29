<script lang="ts">
  import { onMount } from 'svelte';
  import type { Spiel } from '#lib/client/spiele.svelte.ts';
  import { karteLaden } from '#lib/client/stammdaten.ts';
  import { indexieren } from '#lib/domain/auswertung.ts';
  import { abstandKm, ortsauswahl } from '#lib/domain/spiele.ts';
  import { eingabeBereinigen } from '#lib/domain/suche.ts';
  import type { Karte as Kartendaten, Stammdaten } from '#lib/domain/typen.ts';
  import Karte from '#lib/ui/Karte.svelte';
  import Knopf from '#lib/ui/Knopf.svelte';
  import SatzBauen from '#lib/ui/SatzBauen.svelte';
  import Schild from '#lib/ui/Schild.svelte';

  // Die Spiele zwischen Eintragen und Treffer-Ansicht. Der Eintrag ist schon gespeichert.
  type Props = { code: string; stammdaten: Stammdaten; spiele: readonly Spiel[]; onFertig: () => void };
  let { code, stammdaten, spiele, onFertig }: Props = $props();

  const index = $derived(indexieren(stammdaten));
  const kuerzel = $derived(index.kuerzel.get(code)!);
  const kreise = $derived(kuerzel.kreise.map((ags) => index.kreise.get(ags)!));

  let nr = $state(0);
  const spiel = $derived(spiele[nr]);

  // Erst raten
  // svelte-ignore state_referenced_locally
  const auswahl = ortsauswahl(code, stammdaten.kuerzel, Math.random);
  let gewaehlt = $state('');

  // Karte
  let daten = $state.raw<Kartendaten>();
  let tipp = $state.raw<{ x: number; y: number } | null>(null);
  let geprueft = $state(false);
  const km = $derived(tipp ? abstandKm(tipp, kreise) : 0);
  const urteil = $derived(km <= 40 ? 'Volltreffer!' : km <= 120 ? 'Nah dran!' : 'Ganz woanders.');

  // Satz
  let danach = $state('');
  let schild = $state('');

  function weiter() {
    if (nr + 1 < spiele.length) nr++;
    else onFertig();
  }

  function buchstaben(e: Event) {
    const f = e.currentTarget as HTMLInputElement;
    danach = eingabeBereinigen(f.value).slice(0, 2);
    if (f.value.toUpperCase() !== danach) f.value = danach;
  }

  function schildSetzen(e: SubmitEvent) {
    e.preventDefault();
    if (danach) schild = `${code} ${danach}`;
  }

  const fokus = (el: HTMLElement) => el.focus({ preventScroll: true });

  onMount(() => {
    window.scrollTo(0, 0);
    karteLaden().then((k) => (daten = k), () => {});
  });
</script>

<main class={{ karte: spiel === 'karte' }}>
  <div class="kopf">
    <Schild {code} />
    <Knopf art="text" onclick={weiter}>Überspringen</Knopf>
  </div>

  {#key spiel}
    {#if spiel === 'raten'}
      <h1 tabindex="-1" {@attach fokus}>Woher kommt {code}?</h1>
      <div class="orte">
        {#each auswahl as ort (ort)}
          <button type="button" disabled={!!gewaehlt} class={{ richtig: gewaehlt && ort === kuerzel.name, falsch: gewaehlt === ort && ort !== kuerzel.name }}
            onclick={() => (gewaehlt = ort)}>{ort}</button>
        {/each}
      </div>
      <p class="urteil" role="status">{gewaehlt ? (gewaehlt === kuerzel.name ? 'Richtig!' : `Es ist ${kuerzel.name}.`) : ''}</p>
      {#if gewaehlt}<div class="unten"><Knopf groesse="mittel" onclick={weiter}>Weiter</Knopf></div>{/if}
    {:else if spiel === 'karte'}
      <h1 tabindex="-1" {@attach fokus}>Wo ist {code} zu Hause?</h1>
      <p class="urteil" role="status">
        {#if geprueft}{urteil} {kuerzel.name}{km ? `, etwa ${km} km von deinem Tipp.` : '.'}{:else}Tipp auf die Karte. Vergrößern geht auch.{/if}
      </p>
      <div class="kartenplatz">
        {#if daten}
          <Karte {daten} legende={false} nadel={tipp} neu={geprueft ? { kreise: kuerzel.kreise } : {}}
            onTipp={(p) => { if (!geprueft) tipp = { x: p.x, y: p.y }; }} />
        {/if}
      </div>
      <div class="unten">
        {#if geprueft}<Knopf groesse="mittel" onclick={weiter}>Weiter</Knopf>
        {:else}<Knopf groesse="mittel" disabled={!tipp} onclick={() => (geprueft = true)}>Hier ist es</Knopf>{/if}
      </div>
    {:else if spiel === 'satz'}
      {#if !schild}
        <h1 tabindex="-1">Was kommt nach {code}?</h1>
        <form onsubmit={schildSetzen} novalidate>
          <input type="text" aria-label="Buchstaben nach {code}" placeholder="K" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="next" oninput={buchstaben} {@attach fokus} />
          <Knopf type="submit" groesse="mittel" disabled={!danach}>Satz bilden</Knopf>
        </form>
      {:else}
        <h1 tabindex="-1" {@attach fokus}>Dein Satz mit {schild}</h1>
        <SatzBauen {schild} onBehalten={weiter} />
      {/if}
    {/if}
  {/key}
</main>

<style>
  main { display: flex; flex-direction: column; min-height: 100dvh; padding: calc(16px + env(safe-area-inset-top)) var(--rand) calc(20px + env(safe-area-inset-bottom)); }
  main.karte { height: 100dvh; }
  .kopf { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  h1 { margin: 20px 0 0; font: 700 40px/1.02 var(--schrift-schild); text-wrap: balance; overflow-wrap: anywhere; outline: 0; }
  .orte { display: flex; flex-direction: column; gap: 10px; margin-top: 18px; }
  .orte button { min-height: 60px; padding: 8px 16px; border: 2.5px solid var(--offen); border-radius: 16px; background: var(--flaeche); color: var(--tinte); font-size: 20px; font-weight: 600; cursor: pointer; }
  .orte button:disabled { cursor: default; }
  .orte button.richtig { border-color: var(--tinte); background: var(--gelb); color: var(--auf-gelb); }
  .orte button.falsch { border-color: var(--warnrot); color: var(--warnrot); text-decoration: line-through; }
  .urteil { min-height: 26px; margin: 12px 0 0; font-size: 18px; font-weight: 600; line-height: 1.4; }
  .kartenplatz { flex: 1; min-height: 0; margin-top: 8px; }
  .unten { display: grid; margin-top: auto; padding-top: 12px; }
  form { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; }
  input { width: 100%; height: 74px; border: 2.5px solid var(--tinte); border-radius: 14px; background: var(--flaeche); text-align: center; font: 600 48px/1 var(--schrift-schild); text-transform: uppercase; }
  input::placeholder { color: var(--offen); }
</style>
