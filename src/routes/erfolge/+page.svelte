<script lang="ts">
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { erfolgsAnzeige, type ErfolgEintrag } from '#lib/domain/erfolge.ts';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import Stufenbalken from '#lib/ui/Stufenbalken.svelte';
  import Zeichen from '#lib/ui/Zeichen.svelte';

  // Das Layout zeigt die Seite erst, wenn Stammdaten und Konto da sind.
  const anzeige = $derived(erfolgsAnzeige(zustand.auswertung!, zustand.stammdaten!));
  const heimatCode = $derived(zustand.stammdaten!.kuerzel.find((k) => k.haupt && k.kreise.includes(zustand.konto!.heimat))?.code);

  // „Alle Nachbarn“ zeigt das Kürzel der Heimat.
  const aufschrift = (e: ErfolgEintrag) => (e.erfolg.regel.art === 'nachbarn' ? heimatCode : e.erfolg.aufschrift);
  const zuletzt = $derived(anzeige.zuletzt);
  // Der Stammgast zählt einmal, egal für wie viele Kennzeichen.
  const geschafft = $derived(new Set([...anzeige.erreicht, ...(zuletzt ? [zuletzt] : [])].map((e) => e.erfolg.id)).size);
  const beschreibung = (e: ErfolgEintrag) => `${e.text}.${e.erfolg.regel.art === 'jeKuerzel' ? ' Mehr als Gold geht nicht.' : ''}`;
</script>

<svelte:head><title>Erfolge</title></svelte:head>

<main>
  <Kopf titel="Erfolge" />
  <p class="summe">{geschafft} von {zustand.stammdaten!.erfolge.length} erreicht</p>

  {#if zuletzt}
    <section class="letzter" aria-label="Zuletzt erreicht">
      <Zeichen zeichen={zuletzt.erfolg.zeichen} aufschrift={aufschrift(zuletzt)} groesse={92} />
      <div>
        <h2>{zuletzt.name}</h2>
        <p>{beschreibung(zuletzt)}</p>
      </div>
    </section>
  {:else}
    <p class="leer">Noch kein Erfolg. Der erste kommt mit dem ersten Kennzeichen.</p>
  {/if}

  {#if anzeige.fastGeschafft.length}
    <h2 class="fast-titel">Fast geschafft</h2>
    <ul class="fast">
      {#each anzeige.fastGeschafft as e (e.id)}
        <li>
          <Zeichen zeichen={e.erfolg.zeichen} aufschrift={aufschrift(e)} groesse={52} />
          <div>
            <span class="zeile"><strong>{e.name}</strong><span>{e.stand} von {e.ziel}</span></span>
            <Stufenbalken art="linie" stand={e.stand!} ziel={e.ziel!} />
            <small>{e.text}</small>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if anzeige.offen.length}
    <h2 class="fast-titel">Noch offen</h2>
    <ul class="fast">
      {#each anzeige.offen as e (e.id)}
        <li>
          <Zeichen zeichen={e.erfolg.zeichen} aufschrift={aufschrift(e)} groesse={52} />
          <div>
            <span class="zeile"><strong>{e.name}</strong>{#if e.ziel}<span>{e.stand} von {e.ziel}</span>{/if}</span>
            {#if e.ziel}<Stufenbalken art="linie" stand={e.stand!} ziel={e.ziel} />{/if}
            <small>{e.text}</small>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  {#if anzeige.erreicht.length}
    <h2 class="erreicht-titel">Schon erreicht</h2>
    <ul class="erreicht">
      {#each anzeige.erreicht as e (e.id)}
        <li><Zeichen zeichen={e.erfolg.zeichen} aufschrift={aufschrift(e)} />{e.name}</li>
      {/each}
    </ul>
  {/if}
</main>
<Leiste aktiv="erfolge" />

<style>
  main { padding: calc(28px + env(safe-area-inset-top)) var(--rand) calc(var(--leiste) + env(safe-area-inset-bottom) + 24px); }
  ul { margin: 0; padding: 0; list-style: none; }
  h2 { margin: 0; font: 700 25px/1.1 var(--schrift-schild); }
  .letzter, .leer { margin: 18px 0 0; padding: 18px; border-radius: 22px; }
  .letzter { display: flex; align-items: center; gap: 18px; background: var(--stufe-3); color: var(--flaeche); }
  .letzter > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; overflow-wrap: anywhere; }
  .letzter h2 { font-size: 28px; line-height: 1.05; }
  .letzter p { margin: 0; line-height: 1.35; }
  /* Blaue Zeichen heben sich sonst kaum vom blauen Feld ab */
  .letzter :global(svg .blau) { stroke: var(--flaeche); stroke-width: 3px; }
  .leer { background: var(--flaeche); font-size: 17px; line-height: 1.4; }
  .summe { margin: 4px 0 0; font-size: 16px; color: var(--text-2); }
  .fast-titel { margin: 24px 0 6px; }
  .fast li { display: flex; align-items: center; gap: 14px; min-height: 78px; }
  .fast li > div { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; }
  .zeile { display: flex; justify-content: space-between; gap: 8px; font-size: 17px; }
  .zeile strong { font-weight: 600; }
  .zeile > span { white-space: nowrap; }
  small { font-size: 14px; color: var(--text-3); }
  .erreicht-titel { margin: 18px 0 10px; }
  .erreicht { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 14px 8px; }
  .erreicht li {
    display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; text-align: center;
    font-size: 14px; font-weight: 500; line-height: 1.2; hyphens: auto; overflow-wrap: anywhere;
  }
</style>
