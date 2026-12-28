<script lang="ts">
  // Musterseite aller UI-Bausteine mit festen Beispieldaten. Wird in AP-10 entfernt.
  // ?ansicht=… stellt einzelne Mockups zum Danebenlegen nach.
  import { onMount } from 'svelte';
  import type { Erfolg, Karte as Kartendaten, Kreis, Stufe } from '#lib/domain/typen.ts';
  import Karte from '#lib/ui/Karte.svelte';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Lagekarte from '#lib/ui/Lagekarte.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';
  import Schild from '#lib/ui/Schild.svelte';
  import Stufenbalken from '#lib/ui/Stufenbalken.svelte';
  import Zeichen from '#lib/ui/Zeichen.svelte';
  import { farben, neuAltkreise } from './beispiel.ts';

  let daten = $state.raw<Kartendaten>();
  let kreise = $state.raw<Kreis[]>([]);
  let ansicht = $state<string | null>(null);
  let wahl = $state('');
  let eigeneFarben = $state.raw<Record<string, Stufe>>(farben);
  let schalter = $state(true);
  let filter = $state('Alle');
  let aufgebaut = $state(true);

  onMount(async () => {
    ansicht = new URLSearchParams(location.search).get('ansicht') ?? '';
    const lade = async (name: string) => (await fetch(`/daten/${name}.json`)).json();
    [daten, kreise] = await Promise.all([lade('karte'), lade('kreise')]);
  });

  const zeichen: [Erfolg['zeichen'], string][] = [
    ['pfeil', ''], ['kreis', '50'], ['dreieck-unten', '10'], ['achteck', ''],
    ['schild', 'OS'], ['wellen', ''], ['berg', ''], ['raute', '25×']
  ];
  const fast = [
    { zeichen: 'wellen', name: 'Küstenkind', stand: 8, ziel: 10, text: 'Kürzel an Nord- und Ostsee' },
    { zeichen: 'berg', name: 'Gipfelsturm', stand: 3, ziel: 5, text: 'Kürzel aus den Alpen' },
    { zeichen: 'achteck', name: 'Alle 16 Länder', stand: 10, ziel: 16, text: 'Je ein Kürzel aus jedem Bundesland' }
  ] as const;
  const erreicht = [
    { zeichen: 'kreis', aufschrift: '50', name: '50 Kürzel' },
    { zeichen: 'pfeil', aufschrift: '', name: 'Erster Fund' },
    { zeichen: 'dreieck-unten', aufschrift: '10', name: '10 an einem Tag' },
    { zeichen: 'schild', aufschrift: 'OS', name: 'Alle Nachbarn' }
  ] as const;
  const raster: [string, number, Stufe, number][] = [
    ['QLB', 1, 1, 7], ['F', 37, 3, 1], ['HH', 41, 3, 1], ['MO', 1, 1, 3], ['OHA', 0, 0, 7], ['WI', 26, 3, 1],
    ['MY', 0, 0, 5], ['KK', 2, 1, 1], ['OL', 11, 2, 3], ['GRI', 0, 0, 13], ['B', 28, 3, 1], ['LE', 0, 0, 15]
  ];
  const stufenname = ['', 'Bronze', 'Silber', 'Gold'];
  const harz = $derived(kreise.find((k) => k.name === 'Harz')?.ags ?? '15085');
</script>

<svelte:head><title>Entwurf</title></svelte:head>

{#snippet kartenseite()}
  <div class="titelzeile">
    <h1><b>214</b> <span>von 717 Kürzeln</span></h1>
  </div>
  <div class="kartenplatz">
    {#if daten}
      <Karte {daten} {kreise} farben={eigeneFarben} neu={{ altkreise: neuAltkreise }} beschreibung="214 von 717 Kürzeln gesammelt" onAuswahl={(ags) => (wahl = ags)} />
    {/if}
  </div>
  <a class="zuletzt" href="/steckbrief?k=QLB">
    <Schild code="QLB" />
    <span><strong>Quedlinburg</strong><small>Gerade eben entdeckt</small></span>
  </a>
{/snippet}

{#snippet erfolge()}
  <Kopf titel="Erfolge" />
  <div class="letzter">
    <Zeichen zeichen="raute" aufschrift="25×" groesse={92} />
    <div><h2>Stammgast Frankfurt</h2><p>F schon 37× gesehen. Mehr als Gold geht nicht.</p></div>
  </div>
  <h2 class="ab">Fast geschafft</h2>
  {#each fast as e (e.name)}
    <div class="fast">
      <Zeichen zeichen={e.zeichen} groesse={52} />
      <div>
        <span class="zeile"><strong>{e.name}</strong><span>{e.stand} von {e.ziel}</span></span>
        <Stufenbalken art="linie" stand={e.stand} ziel={e.ziel} />
        <small>{e.text}</small>
      </div>
    </div>
  {/each}
  <h2 class="ab">Schon erreicht</h2>
  <div class="erreicht">
    {#each erreicht as e (e.name)}<div><Zeichen zeichen={e.zeichen} aufschrift={e.aufschrift} />{e.name}</div>{/each}
  </div>
{/snippet}

{#snippet sammlung()}
  <Kopf titel="Sammlung" />
  <div class="reihe filterreihe">
    {#each ['Alle', 'Gesammelt', 'Fehlt noch'] as f (f)}
      <Knopf art="filter" aktiv={filter === f} onclick={() => (filter = f)}>{f}</Knopf>
    {/each}
  </div>
  <p class="anzahl">214 gesammelt, 503 noch offen</p>
  <div class="raster">
    {#each raster as [code, n, stufe, punkte] (code)}
      <a href="/steckbrief?k={code}">
        <Schild {code} groesse="raster" stufe={stufe || undefined} offen={!n} />
        <span class="zeile"><strong>{n ? `${n}×` : 'offen'}</strong><small>{n ? stufenname[stufe] : `${punkte} Punkte`}</small></span>
      </a>
    {/each}
  </div>
{/snippet}

{#snippet steckbrief()}
  <div class="steckkopf">
    <Kopf zurueck="/" />
    <div class="lage">{#if daten}<Lagekarte {daten} altkreis="Quedlinburg" kreise={[harz]} beschreibung="Lage von Quedlinburg" />{/if}</div>
    <div class="gross-schild"><Schild code="QLB" groesse="gross" /></div>
  </div>
  <div class="inhalt">
    <div class="reihe"><Schild code="HZ" /><Schild code="HBS" /><Schild code="WR" /></div>
    <Stufenbalken art="kompakt" stand={1}>
      <a class="letzte" href="/steckbrief?k=QLB">Heute, 14:32 in Kreis Gütersloh</a>
    </Stufenbalken>
    <div class="paar"><Knopf art="rand" href="/satzspiel?k=QLB">Satz bauen</Knopf><Knopf href="/eintragen">Nochmal gesehen</Knopf></div>
  </div>
{/snippet}

{#snippet treffer(code: string, stand: number, titel: string)}
  <div class="treffer">
    <div class="mitte"><Schild {code} groesse="treffer" /></div>
    <h1>{titel}</h1>
    <Stufenbalken {stand} />
    <div class="paar unten"><Knopf art="rand" href="/steckbrief?k={code}">Steckbrief</Knopf><Knopf art="weiss">Nächstes</Knopf></div>
  </div>
{/snippet}

{#snippet eintragen()}
  <div class="gelbseite">
    <Kopf titel="Was siehst du?" schliessen="/" />
    <div class="abstand">
      <Schild groesse="eingabe">
        <input aria-label="Kürzel, ein bis drei Buchstaben" value="QLB" maxlength="3" />
      </Schild>
    </div>
    <div class="abstand"><Knopf groesse="gross">QLB gesehen</Knopf></div>
    <div><Knopf art="pille">Ort: Kreis Gütersloh</Knopf></div>
    <div><Knopf art="pille">Ohne Ort</Knopf></div>
    <Knopf groesse="gross" disabled>Kürzel fehlt noch</Knopf>
    <div class="vier">
      {#each [['F', 37], ['HH', 41], ['MS', 34], ['WI', 26]] as [c, n] (c)}
        <Knopf art="kachel"><span class="kc">{c}</span><span class="kn">{n}×</span><span class="nur-vorlesen">noch einmal zählen</span></Knopf>
      {/each}
    </div>
  </div>
{/snippet}

{#if ansicht === 'messung'}
  <main class="seite">
    <!-- für tests/e2e/ui.spec.ts: Aufbauzeit, Farbwechsel und Antippen -->
    <div class="reihe">
      <Knopf art="filter" onclick={() => (aufgebaut = !aufgebaut)}>Karte neu aufbauen</Knopf>
      <Knopf art="filter" onclick={() => (eigeneFarben = eigeneFarben === farben ? {} : farben)}>Farben wechseln</Knopf>
    </div>
    <!-- feste Höhe, damit die Karte nach dem Antippen nicht verrutscht -->
    <p class="wahl"><output data-testid="wahl">{wahl}</output></p>
    <div class="kartenplatz">
      {#if daten && aufgebaut}
        <Karte {daten} {kreise} farben={eigeneFarben} neu={{ altkreise: neuAltkreise }} onAuswahl={(ags) => (wahl = ags)} />
      {/if}
    </div>
  </main>
{:else if ansicht === 'karte'}
  <main class="seite fest">{@render kartenseite()}</main>
  <Leiste aktiv="karte" />
{:else if ansicht === 'erfolge'}
  <main class="seite">{@render erfolge()}</main>
  <Leiste aktiv="erfolge" />
{:else if ansicht === 'sammlung'}
  <main class="seite">{@render sammlung()}</main>
  <Leiste aktiv="sammlung" />
{:else if ansicht === 'steckbrief'}
  <main>{@render steckbrief()}</main>
{:else if ansicht === 'treffer'}
  <main>{@render treffer('KK', 5, 'Silber für Kempen-Krefeld!')}</main>
{:else if ansicht === 'eintragen'}
  <main>{@render eintragen()}</main>
{:else if ansicht === ''}
  <main>
    <section class="seite"><Kopf titel="Entwurf" /></section>

    <section class="seite" aria-label="Schild">
      <h2 class="ab">Schild</h2>
      <div class="reihe">
        <Schild code="QLB" groesse="mini" /><Schild code="F" /><Schild code="QLB" /><Schild code="OHA" offen />
        <Schild code="OL" stufe={2} />
      </div>
      <div class="reihe"><Schild code="QLB" groesse="gross" /><Schild code="LE" groesse="gross" offen /></div>
      <Schild code="ABC" groesse="riesig" />
    </section>

    <section class="seite">{@render sammlung()}</section>
    <section class="seite">{@render erfolge()}</section>

    <section class="seite" aria-label="Zeichen">
      <h2 class="ab">Zeichen</h2>
      <div class="reihe">{#each zeichen as [z, a] (z)}<Zeichen zeichen={z} aufschrift={a} />{/each}</div>
      <div class="reihe"><Zeichen zeichen="schild" /><Zeichen zeichen="kreis" aufschrift="500" /></div>
    </section>

    <section class="seite" aria-label="Stufenbalken">
      <h2 class="ab">Stufenbalken</h2>
      {#each [0, 1, 4, 5, 24, 25] as n (n)}<Stufenbalken art="kompakt" stand={n} />{/each}
      {#each [1, 42] as n (n)}<Stufenbalken stand={n} />{/each}
    </section>

    <section aria-label="Meldung">
      <Meldung>Neu anmelden, damit nichts verloren geht</Meldung>
      <Meldung art="blau" aktion={{ text: 'Laden', onclick: () => (wahl = 'laden') }}>Eine neue Version ist da.</Meldung>
      <div class="seite">
        <Meldung art="feld" href="/eintragen">Trag dein erstes Kennzeichen ein</Meldung>
        <Meldung art="erfolg" href="/erfolge">
          {#snippet zeichen()}<Zeichen zeichen="kreis" aufschrift="50" groesse={40} />{/snippet}
          50 Kürzel
        </Meldung>
      </div>
    </section>

    <section class="seite" aria-label="Knopf">
      <h2 class="ab">Knopf</h2>
      <Knopf groesse="gross">Anmelden</Knopf>
      <Knopf art="blau" groesse="mittel">Satz behalten</Knopf>
      <Knopf art="blau" groesse="mittel" disabled>Satz behalten</Knopf>
      <div class="paar"><Knopf art="rand">Sicherung laden</Knopf><Knopf>Abmelden</Knopf></div>
      <div class="reihe">
        <Knopf art="text">Alle Fundorte löschen</Knopf>
        <Knopf art="filter">Neues Schild</Knopf>
        <Knopf art="schalter" aktiv={schalter} aria-label="Fundort merken" onclick={() => (schalter = !schalter)} />
      </div>
    </section>

    <section aria-label="Eintragen">{@render eintragen()}</section>
    <section aria-label="Treffer">{@render treffer('HH', 42, 'Schon wieder Hamburg!')}</section>
    <section aria-label="Steckbrief">{@render steckbrief()}</section>

    <section class="seite" aria-label="Kopf">
      <Kopf zurueck="/" titel="Mehr" />
      <Kopf titel="Satzspiel">{#snippet aktion()}<Knopf art="filter">Neues Schild</Knopf>{/snippet}</Kopf>
    </section>

    <section class="seite" aria-label="Karte">
      {@render kartenseite()}
    </section>
  </main>
  <Leiste />
{/if}

<style>
  .seite { padding: 28px var(--rand) 0; }
  main.seite, main:not(.seite) > section:last-child { padding-bottom: calc(var(--leiste) + 24px); }
  section.seite { display: flex; flex-direction: column; gap: 12px; }
  .fest { display: flex; flex-direction: column; height: 100dvh; padding-bottom: var(--leiste); }
  .reihe { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
  .paar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .wahl { height: 24px; margin: 8px 0 0; }
  h2 { margin: 0; font: 700 25px/1.1 var(--schrift-schild); }
  .ab { margin: 24px 0 6px; }

  .titelzeile h1 { margin: 0; display: flex; align-items: baseline; gap: 8px; font-family: var(--schrift-schild); line-height: 0.9; }
  .titelzeile b { font-size: 72px; letter-spacing: -0.01em; }
  .titelzeile span { font-size: 22px; font-weight: 600; color: var(--text-3); }
  .kartenplatz { flex: 0 1 506px; min-height: 0; height: 506px; margin-top: 18px; }
  .zuletzt { display: flex; flex: none; align-items: center; gap: 14px; margin-top: 12px; padding: 12px 14px; border-radius: 18px; background: var(--flaeche); color: var(--tinte); text-decoration: none; }
  .zuletzt > span:last-child { display: flex; flex-direction: column; font-size: 17px; }
  .zuletzt small { font-size: 14px; color: var(--text-3); }

  .letzter { display: flex; align-items: center; gap: 18px; margin-top: 18px; padding: 18px; border-radius: 22px; background: var(--stufe-3); color: var(--flaeche); }
  .letzter h2 { font: 700 28px/1.05 var(--schrift-schild); }
  .letzter p { margin: 4px 0 0; line-height: 1.35; }
  .fast { display: flex; align-items: center; gap: 14px; min-height: 78px; }
  .fast > div { flex: 1; display: flex; flex-direction: column; gap: 6px; }
  .fast .zeile { display: flex; justify-content: space-between; font-size: 17px; }
  .fast small { font-size: 14px; color: var(--text-3); }
  .erreicht { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin-top: 4px; }
  .erreicht div { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; font-size: 14px; font-weight: 500; line-height: 1.2; }

  .filterreihe { margin-top: 16px; gap: 8px; }
  .anzahl { margin: 16px 0 12px; color: var(--text-2); }
  .raster { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 10px; }
  .raster a { display: flex; flex-direction: column; gap: 7px; color: var(--tinte); text-decoration: none; }
  .raster .zeile { display: flex; justify-content: space-between; align-items: center; height: 22px; font-size: 15px; }
  .raster small { font-size: 14px; color: var(--text-2); }

  .steckkopf { position: relative; height: 336px; padding: 16px 20px 24px; background: var(--gelb); }
  .lage { position: absolute; right: 14px; top: 18px; }
  .gross-schild { margin-top: 12px; }
  .inhalt { display: flex; flex-direction: column; gap: 24px; padding: 20px; }
  .letzte { display: flex; align-items: center; min-height: 44px; margin: -4px 0 -8px; color: var(--tinte); text-decoration: none; }

  .treffer { display: flex; flex-direction: column; min-height: 100dvh; padding: 24px 20px; background: var(--blau); color: var(--flaeche); }
  .mitte { align-self: center; margin-top: 24px; }
  .treffer h1 { margin: 34px 0 28px; font: 700 52px/0.98 var(--schrift-schild); }
  .unten { margin-top: auto; padding-top: 24px; }

  .gelbseite { display: flex; flex-direction: column; gap: 10px; padding: 24px 20px; background: var(--gelb); }
  .abstand { display: grid; margin-top: 10px; }
  input { flex: 1; width: 100%; min-width: 0; border: 0; padding: 0; background: transparent; text-align: center; font: 600 114px/1 var(--schrift-schild); letter-spacing: 0.04em; text-transform: uppercase; outline: 0; }
  .vier { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .kc { font: 600 30px/1 var(--schrift-schild); }
  .kn { font-size: 14px; font-weight: 500; }
  .nur-vorlesen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
