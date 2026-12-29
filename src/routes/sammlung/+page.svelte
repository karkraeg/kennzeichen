<script module lang="ts">
  const FILTER = ['Alle', 'Gesammelt', 'Fehlt noch'] as const;
  // Bleibt erhalten, wenn man aus dem Steckbrief zurückkommt.
  let gemerkt: { filter: (typeof FILTER)[number]; suche: string; nachPunkten: 'aus' | 'ab' | 'auf' } = { filter: 'Alle', suche: '', nachPunkten: 'aus' };
</script>

<script lang="ts">
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { indexieren } from '#lib/domain/auswertung.ts';
  import { zahl } from '#lib/domain/format.ts';
  import { STUFEN_NAMEN } from '#lib/domain/stufen.ts';
  import { sammlungSuchen } from '#lib/domain/suche.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';
  import Schild from '#lib/ui/Schild.svelte';

  // Höchstens so viel bringen die ersten Funde; Wiedersehen zählt obendrauf und steht nur unter „Mehr“.
  const moeglich = $derived(zustand.stammdaten!.kuerzel.reduce((s, k) => s + k.punkte, 0));
  let filter = $state(gemerkt.filter);
  let suche = $state(gemerkt.suche);
  let nachPunkten = $state(gemerkt.nachPunkten);
  $effect(() => {
    gemerkt = { filter, suche, nachPunkten };
  });

  const stamm = $derived(zustand.stammdaten!);
  const zaehler = $derived(zustand.auswertung?.zaehler ?? {});
  // zuletzt gesehene zuerst, danach die offenen alphabetisch
  const gesammelt = $derived.by(() => {
    const index = indexieren(stamm);
    return [...new Set(zustand.letzte.map((s) => s.code))].map((code) => index.kuerzel.get(code)!);
  });
  const offen = $derived(stamm.kuerzel.filter((k) => !zaehler[k.code]).sort((a, b) => a.code.localeCompare(b.code, 'de')));
  const liste = $derived(filter === 'Gesammelt' ? gesammelt : filter === 'Fehlt noch' ? offen : [...gesammelt, ...offen]);
  // Das Sortieren ist stabil, deshalb bei gleichen Punkten nach Kennzeichen.
  const sortiert = $derived.by(() => {
    if (nachPunkten === 'aus') return liste;
    const richtung = nachPunkten === 'ab' ? -1 : 1;
    return [...liste].sort((a, b) => richtung * (a.punkte - b.punkte) || a.code.localeCompare(b.code, 'de'));
  });
  /** aus → meiste Punkte zuerst → wenigste zuerst → aus */
  const weiterSortieren = () => (nachPunkten = nachPunkten === 'aus' ? 'ab' : nachPunkten === 'ab' ? 'auf' : 'aus');
  const treffer = $derived(sammlungSuchen(suche, sortiert));
  // Je 8 Reihen ein Block, den der Browser außerhalb des Bildes weder setzt noch zeichnet.
  // Gemessen: flüssiger als `content-visibility` je Schild oder je Reihe.
  const BLOCK = 24;
  const bloecke = $derived(Array.from({ length: Math.ceil(treffer.length / BLOCK) }, (_, i) => treffer.slice(i * BLOCK, (i + 1) * BLOCK)));

  const zeile = $derived.by(() => {
    if (suche.trim()) return treffer.length ? `${zahl(treffer.length)} gefunden` : 'Nichts gefunden';
    if (nachPunkten !== 'aus') return nachPunkten === 'ab' ? 'Die seltensten zuerst' : 'Die häufigsten zuerst';
    if (filter === 'Gesammelt') return 'So oft hast du sie gesehen';
    if (filter === 'Fehlt noch') return 'So viele Punkte bringt der erste Fund';
    return `${zahl(gesammelt.length)} gesammelt, ${zahl(offen.length)} noch offen`;
  });
</script>

<svelte:head><title>Sammlung</title></svelte:head>

<main>
  <Kopf titel="Sammlung">
    {#snippet aktion()}
      <label class="suche">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
        <input type="search" bind:value={suche} placeholder="Suchen" aria-label="Suchen nach Kennzeichen oder Ort"
          autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search" />
      </label>
    {/snippet}
  </Kopf>
  <div class="filter">
    {#each FILTER as f (f)}
      <Knopf art="filter" aktiv={filter === f} onclick={() => (filter = f)}>{f}</Knopf>
    {/each}
    <Knopf art="filter" class="sortieren" aktiv={nachPunkten !== 'aus'} onclick={weiterSortieren}>{nachPunkten === 'ab' ? '↓' : nachPunkten === 'auf' ? '↑' : '⇅'} Nach Punkten</Knopf>
  </div>
  <p class="anzahl" aria-live="polite">{zeile}</p>
  <p class="stand-punkte"><strong>{zahl(gesammelt.reduce((s, k) => s + k.punkte, 0))} von {zahl(moeglich)}</strong> Punkten für neue Kennzeichen</p>
  {#if filter === 'Gesammelt' && !gesammelt.length}
    <div class="leer"><Meldung art="feld" href="/eintragen">Trag dein erstes Kennzeichen ein</Meldung></div>
  {/if}
  <div class="raster">
    {#each bloecke as block, i (i)}
      <div class="block">
        {#each block as k (k.code)}
          {const n = $derived(zaehler[k.code] ?? 0)}
          {const stufe = $derived(zustand.auswertung?.stufen[k.code])}
          <a href="/steckbrief?k={encodeURIComponent(k.code)}">
            <Schild code={k.code} groesse="raster" {stufe} offen={!n} />
            <span class="stand">
              <strong>{n ? `${zahl(n)}×` : 'offen'}</strong>
              <small>{n && nachPunkten === 'aus' ? STUFEN_NAMEN[stufe ?? 0] : k.punkte === 1 ? '1 Punkt' : `${k.punkte} Punkte`}</small>
            </span>
          </a>
        {/each}
      </div>
    {/each}
  </div>
</main>
<Leiste aktiv="sammlung" />

<style>
  main { padding: calc(28px + env(safe-area-inset-top)) var(--rand) calc(var(--leiste) + env(safe-area-inset-bottom) + 24px); }
  .suche {
    display: flex; align-items: center; gap: 6px; width: min(170px, 38vw); height: 44px; padding: 0 12px;
    border-radius: 22px; background: var(--flaeche-2); color: var(--tinte); cursor: text;
  }
  .suche:focus-within { outline: 3px solid var(--blau); outline-offset: 2px; }
  .suche svg { flex: none; }
  input { flex: 1; width: 100%; min-width: 0; height: 44px; padding: 0; border: 0; background: transparent; font-size: 16px; font-weight: 600; outline: 0; }
  input::placeholder { color: var(--text-2); }
  /* Tablet: mehr Schilder je Zeile statt breiterer */
  @media (min-width: 700px) {
    main { --rand: max(24px, (100vw - 960px) / 2); }
    .block { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  }
  .filter { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
  .anzahl { margin: 16px 0 0; color: var(--text-2); }
  .stand-punkte { margin: 2px 0 12px; color: var(--text-2); }
  .leer { display: grid; margin-bottom: 16px; }
  .raster { display: flex; flex-direction: column; gap: 16px; }
  /* der Innenabstand lässt dem Fokusrahmen Platz, content-visibility schneidet sonst ab */
  .block {
    display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 10px; margin: -6px; padding: 6px;
    content-visibility: auto; contain-intrinsic-size: auto 840px;
  }
  a { display: flex; flex-direction: column; gap: 7px; color: var(--tinte); text-decoration: none; scroll-margin-bottom: calc(var(--leiste) + 16px); }
  .stand { display: flex; justify-content: space-between; align-items: center; height: 22px; white-space: nowrap; }
  strong { font-size: 15px; font-weight: 600; }
  small { font-size: 14px; color: var(--text-2); }
</style>
