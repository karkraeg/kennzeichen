<script module lang="ts">
  // Adresse, mit der die App direkt im Steckbrief gestartet wurde: Von dort führt kein „Zurück“ in die App.
  let start: string | null = null;
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import { karteLaden, ortstexteLaden } from '#lib/client/stammdaten.ts';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { indexieren } from '#lib/domain/auswertung.ts';
  import { fahrzeugzahl, zahl, zeitpunkt } from '#lib/domain/format.ts';
  import { hervorheben } from '#lib/domain/herleitung.ts';
  import type { Karte, Ortstext } from '#lib/domain/typen.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Lagekarte from '#lib/ui/Lagekarte.svelte';
  import PunkteErklaerung from '#lib/ui/PunkteErklaerung.svelte';
  import Schild from '#lib/ui/Schild.svelte';
  import Stufenbalken from '#lib/ui/Stufenbalken.svelte';
  // dieselbe Schreibweise wie das Fundort-Feld beim Eintragen
  import { kreisname } from '../eintragen/kreisname.ts';
  import { aufzaehlung, auchIn, kreisName, kreiseMitLand } from './namen.ts';

  let daten = $state.raw<Karte>();
  let texte = $state.raw<Record<string, Ortstext>>({});
  onMount(() => {
    // Beides ist Beiwerk: Die Seite steht auch ohne.
    karteLaden().then((k) => (daten = k), () => {});
    ortstexteLaden().then((t) => (texte = t), () => {});
  });

  // Wer aus der App kommt, geht mit dem Pfeil dorthin zurück, wo er war.
  let ausApp = $state(false);
  let listeOffen = $state(false);
  let punkteOffen = $state(false);
  afterNavigate(({ from, type }) => {
    if (type === 'enter') start = location.href;
    ausApp = !!from && location.href !== start;
    listeOffen = false;
    punkteOffen = false;
  });
  function zurueck(e: MouseEvent) {
    if (!ausApp || !(e.target as Element).closest('a')) return;
    e.preventDefault();
    history.back();
  }

  const index = $derived(indexieren(zustand.stammdaten!));
  const kuerzel = $derived(index.kuerzel.get((page.url.searchParams.get('k') ?? '').toUpperCase()));
  $effect(() => {
    if (!kuerzel && page.url.pathname === '/steckbrief') void goto('/', { replace: true });
  });

  const kreise = $derived(kuerzel?.kreise.map((ags) => index.kreise.get(ags)!) ?? []);
  const weitere = $derived(
    [...new Set(kreise.flatMap((k) => k.kuerzel))].filter((c) => c !== kuerzel?.code && index.kuerzel.has(c)).sort((a, b) => a.localeCompare(b, 'de'))
  );
  const betont = $derived(kuerzel ? hervorheben(kuerzel.name, kuerzel.herleitung, kuerzel.code) : null);
  const lang = $derived(kuerzel?.name.split(/[\s-]+/).some((w) => w.length > 13) ?? false);
  const fahrzeuge = $derived(kuerzel ? fahrzeugzahl(kuerzel.bestand, kuerzel.bestandArt) : '');
  const ortstext = $derived(kuerzel ? texte[kuerzel.code] : undefined);

  const stand = $derived(kuerzel ? (zustand.auswertung?.zaehler[kuerzel.code] ?? 0) : 0);
  const sichtungen = $derived(zustand.letzte.filter((s) => s.code === kuerzel?.code));
  // Eingetragen und gefeiert wird auf der Eingabeseite; der Wechsel verhindert doppeltes Antippen.
  let traegtEin = $state(false);
  async function nochmal() {
    traegtEin = true;
    try {
      await goto('/eintragen', { state: { nochmal: kuerzel!.code } });
    } finally {
      traegtEin = false;
    }
  }

  const wann = (s: { am: number; ort: string | null }) => {
    const ort = s.ort ? kreisname(s.ort, zustand.stammdaten!.kreise) : null;
    return zeitpunkt(s.am, Date.now()) + (ort ? ` in ${ort}` : '');
  };
</script>

<svelte:head><title>{kuerzel ? `${kuerzel.code} ${kuerzel.name}` : 'Steckbrief'}</title></svelte:head>

{#snippet nadel()}
  <svg class="nadel" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6-7-11.5a7 7 0 0 1 14 0C19 15 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
{/snippet}

{#if kuerzel}
  <main>
    <div class="kopf">
      <div class="oben">
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div onclickcapture={zurueck}><Kopf zurueck="/" zurueckText={ausApp ? 'Zurück' : 'Zurück zur Karte'} /></div>
        <div class="schildplatz"><Schild code={kuerzel.code} groesse="gross" /></div>
      </div>
      <div class="lage">
        {#if daten}
          <Lagekarte {daten} kreise={kuerzel.kreise} altkreis={kuerzel.altkreis} beschreibung="Lage: {aufzaehlung(kreise.map(kreisName))}" />
        {/if}
      </div>
      <h1 class={{ lang }} tabindex="-1">
        {#if betont}{#each betont as a, i (i)}{#if a.stark}<strong>{a.text}</strong>{:else}{a.text}{/if}{/each}{:else}{kuerzel.name}{/if}
      </h1>
      {#if !betont}<p class="von">von {kuerzel.herleitung}</p>{/if}
      <p class="kreise">{kreiseMitLand(kreise)}</p>
    </div>

    <div class="inhalt">
      <dl>
        <div>
          <dt>Fahrzeuge</dt>
          <dd class={{ lang: fahrzeuge.length > 11 }}>{#if fahrzeuge.startsWith('rund ')}<small>rund</small>{' '}{fahrzeuge.slice(5)}{:else}{fahrzeuge}{/if}</dd>
        </div>
        <div><dt>Punkte</dt><dd>{kuerzel.punkte}</dd></div>
        <div><dt>gesehen</dt><dd>{zahl(stand)}×</dd></div>
      </dl>

      <div class="warum">
        <Knopf art="text" aria-expanded={punkteOffen} onclick={() => (punkteOffen = !punkteOffen)}>Warum {kuerzel.punkte === 1 ? '1 Punkt' : `${kuerzel.punkte} Punkte`}?</Knopf>
        {#if punkteOffen}<PunkteErklaerung />{/if}
      </div>

      {#if ortstext || !kuerzel.haupt}
        <section>
          <h2>Gut zu wissen</h2>
          {#if ortstext}
            <p>{ortstext.text}</p>
          {/if}
          {#if !kuerzel.haupt}
            <!-- GRI, ROS: Der Ort selbst liegt heute nicht in dem Kreis, der das Kürzel führt -->
            {#if kuerzel.gemeinde && !kuerzel.kreise.includes(kuerzel.gemeinde.slice(0, 5))}
              <p>{kuerzel.code} ist ein Altkennzeichen. Zugeteilt wird es heute für {aufzaehlung(kreise.map(kreisName))}.</p>
            {:else}
              <p>{kuerzel.code} ist ein Altkennzeichen. Der Kreis heißt heute {aufzaehlung(kreise.map(kreisName))}.</p>
            {/if}
          {/if}
          {#if ortstext}
            <p class="quellen">
              <a class="quelle" href={ortstext.url} target="_blank" rel="noopener noreferrer">Wikipedia</a>,
              <a class="quelle" href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>
            </p>
          {/if}
        </section>
      {/if}

      {#if weitere.length}
        <section>
          <h2>{auchIn(kreise)}</h2>
          <div class="schilder">
            {#each weitere as code (code)}
              <a href="/steckbrief?k={encodeURIComponent(code)}"><Schild {code} /></a>
            {/each}
          </div>
        </section>
      {/if}

      {#if sichtungen.length}
        <Stufenbalken art="kompakt" {stand}>
          <button type="button" class="letzte" aria-expanded={listeOffen} onclick={() => (listeOffen = !listeOffen)}>
            {#if sichtungen[0]!.ort}{@render nadel()}{/if}
            <span>{wann(sichtungen[0]!)}</span>
            <svg class={['pfeil', { offen: listeOffen }]} width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4l6 6-6 6" /></svg>
          </button>
          {#if listeOffen}
            <ul aria-label="Alle Sichtungen">
              {#each sichtungen as s, i (s.id)}
                <li>
                  {#if s.ort}{@render nadel()}{/if}
                  <span>{wann(s)}{#if i === sichtungen.length - 1}<small>zuerst gesehen</small>{/if}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </Stufenbalken>
      {:else}
        <div class="noch-nicht">
          <strong>Noch nicht gesehen</strong>
          <span>{kuerzel.punkte === 1 ? '1 Punkt' : `${kuerzel.punkte} Punkte`} beim ersten Fund</span>
        </div>
      {/if}

      <div class="paar">
        <Knopf art="rand" href="/satzspiel?k={encodeURIComponent(kuerzel.code)}">Satz bauen</Knopf>
        <Knopf onclick={nochmal} disabled={traegtEin}>{stand ? 'Nochmal gesehen' : 'Gesehen'}</Knopf>
      </div>
    </div>
  </main>
{/if}

<style>
  main { display: flex; flex-direction: column; min-height: 100dvh; }
  .kopf { position: relative; display: flex; flex-direction: column; min-height: 336px; padding: calc(16px + env(safe-area-inset-top)) var(--rand) 24px; background: var(--gelbgrund); }
  /* hält die Überschrift unter der Lagekarte, auch wenn sie mehrere Zeilen braucht: 18 px + 202 px Karte */
  .oben { min-height: 208px; }
  .schildplatz { display: flex; margin-top: 12px; }
  .lage { position: absolute; right: calc(var(--rand) - 6px); top: 18px; }
  h1 {
    margin: auto 0 0; font: 500 56px/0.95 var(--schrift-schild); hyphens: auto; overflow-wrap: break-word;
  }
  h1.lang { font-size: 40px; line-height: 1.05; }
  h1 strong { font-weight: 700; text-decoration: underline; text-decoration-thickness: 5px; text-underline-offset: 7px; }
  .kopf p { margin: 14px 0 0; font-size: 17px; font-weight: 500; }
  .kopf .von + .kreise { margin-top: 4px; }
  .inhalt { display: flex; flex: 1; flex-direction: column; gap: 24px; padding: 20px var(--rand) calc(20px + env(safe-area-inset-bottom)); }
  dl { display: grid; grid-template-columns: minmax(max-content, 1.3fr) 1fr 1fr; gap: 12px; align-items: end; margin: 0; }
  dl div { display: flex; flex-direction: column-reverse; gap: 2px; min-width: 0; }
  dd { margin: 0; font: 700 40px/1 var(--schrift-schild); white-space: nowrap; }
  dd small { font-size: 18px; }
  dd.lang { font-size: 34px; line-height: 1; }
  dt { font-size: 14px; color: var(--text-3); }
  .warum { margin: -16px 0 -8px; }
  .warum :global(.knopf) { padding: 0; }
  section { display: flex; flex-direction: column; gap: 10px; }
  h2 { margin: 0; font: 700 25px/1.1 var(--schrift-schild); }
  section p { margin: 0; font-size: 17px; line-height: 1.45; }
  section .quellen { display: flex; align-items: center; gap: 4px; margin: -10px 0; font-size: 14px; }
  .quelle { display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; color: var(--blau); }
  .schilder { display: flex; flex-wrap: wrap; gap: 10px; }
  .letzte {
    display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; margin: -4px 0 -8px; padding: 0;
    border: 0; background: transparent; font-size: 16px; text-align: left; cursor: pointer;
  }
  .letzte span { flex: 1; min-width: 0; }
  .letzte .nadel, li .nadel { flex: none; }
  .pfeil { flex: none; color: var(--text-3); }
  .pfeil.offen { transform: rotate(90deg); }
  ul { margin: 4px 0 -8px; padding: 0; list-style: none; }
  li { display: flex; align-items: center; gap: 10px; min-height: 44px; border-top: 1px solid var(--linie); content-visibility: auto; contain-intrinsic-size: auto 44px; }
  li small { display: block; font-size: 14px; color: var(--text-3); }
  .noch-nicht { display: flex; flex-direction: column; gap: 4px; padding: 16px; border-radius: 20px; background: var(--flaeche); font-size: 17px; }
  .paar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: auto; }
</style>
