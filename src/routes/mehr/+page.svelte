<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { metaLaden, type Meta } from '#lib/client/stammdaten.ts';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { uhrzeit, lokalerTag, zahl, relativeZeit, zeitpunkt } from '#lib/domain/format.ts';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Kopf from '#lib/ui/Kopf.svelte';
  import Mitsammeln from '#lib/ui/Mitsammeln.svelte';
  import PunkteErklaerung from '#lib/ui/PunkteErklaerung.svelte';
  import Schild from '#lib/ui/Schild.svelte';
  import SpieleEinstellungen from '#lib/ui/SpieleEinstellungen.svelte';
  import { kreisname } from '../eintragen/kreisname.ts';

  /** So lange lässt sich „Löschen“ zurücknehmen */
  const FRIST_MS = 6_000;

  let jetzt = $state(Date.now());
  let online = $state(true);
  let meta = $state.raw<Meta | null>(null);
  let schaltet = $state(false);
  let nichtErlaubt = $state(false);
  let laedt = $state(false);
  let hinweis = $state('');
  let vorgemerkt = $state<string[]>([]);
  const fristen = new Map<string, ReturnType<typeof setTimeout>>();

  const eintraege = $derived(zustand.letzte.slice(0, 20));
  const punkteWerte = $derived(new Map(zustand.stammdaten!.kuerzel.map((k) => [k.code, k.punkte])));
  const moeglich = $derived([...punkteWerte.values()].reduce((s, p) => s + p, 0));
  const ausNeuen = $derived(Object.keys(zustand.auswertung?.zaehler ?? {}).reduce((s, code) => s + (punkteWerte.get(code) ?? 0), 0));
  const mitOrten = $derived(zustand.letzte.some((s) => s.ort));
  const fundortAn = $derived(zustand.fundort !== 'aus');
  const wartend = $derived(
    `${zahl(zustand.offen)} ${zustand.saetze.some((s) => s.offen)
      ? zustand.offen === 1 ? 'Eintrag' : 'Einträge'
      : zustand.offen === 1 ? 'Sichtung' : 'Sichtungen'}`
  );

  function wann(am: number, ort: string | null): string {
    const zeit = lokalerTag(am) === lokalerTag(jetzt) ? uhrzeit(am) : zeitpunkt(am, jetzt);
    const name = ort && kreisname(ort, zustand.stammdaten!.kreise);
    return name ? `${zeit}, ${name}` : zeit;
  }

  function vergessen(id: string) {
    clearTimeout(fristen.get(id));
    fristen.delete(id);
    vorgemerkt = vorgemerkt.filter((x) => x !== id);
  }

  async function jetztLoeschen(id: string) {
    clearTimeout(fristen.get(id));
    fristen.delete(id);
    await zustand.loeschen(id);
    vorgemerkt = vorgemerkt.filter((x) => x !== id);
  }

  /** Erst nach der Frist wird wirklich gelöscht */
  function loeschen(id: string) {
    vorgemerkt = [...vorgemerkt, id];
    fristen.set(id, setTimeout(() => void jetztLoeschen(id), FRIST_MS));
  }

  /** Wer die Seite verlässt oder abmeldet, hat sich entschieden. */
  const allesLoeschen = () => Promise.all([...fristen.keys()].map(jetztLoeschen));

  async function schalten() {
    schaltet = true;
    nichtErlaubt = false;
    try {
      nichtErlaubt = !(await zustand.fundortSchalten(!fundortAn));
    } finally {
      schaltet = false;
    }
  }

  async function fundorteLoeschen() {
    if (confirm('Alle gespeicherten Fundorte löschen?')) await zustand.alleFundorteLoeschen();
  }

  async function sicherung() {
    laedt = true;
    hinweis = '';
    try {
      // erst übertragen, damit die Sicherung alles enthält
      await zustand.abgleichen();
      const antwort = await fetch('/api/export');
      if (antwort.status === 401) {
        hinweis = 'Dafür musst du dich neu anmelden.';
        return;
      }
      if (!antwort.ok) throw new Error();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(await antwort.blob());
      link.download = antwort.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'kennzeichen.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      if (zustand.offen) hinweis = `Noch nicht in der Sicherung: ${wartend}.`;
    } catch {
      hinweis = 'Für die Sicherung braucht die App Netz.';
    } finally {
      laedt = false;
    }
  }

  async function abmelden() {
    await allesLoeschen();
    const n = zustand.offen;
    const frage = n === 1 ? '1 Eintrag ist noch nicht übertragen und geht verloren.' : `${zahl(n)} Einträge sind noch nicht übertragen und gehen verloren.`;
    if (n > 0 && !confirm(frage)) return;
    await zustand.abmelden();
    await goto('/anmelden', { replace: true });
  }

  onMount(() => {
    const netz = () => (online = navigator.onLine);
    netz();
    addEventListener('online', netz);
    addEventListener('offline', netz);
    const takt = setInterval(() => (jetzt = Date.now()), 15_000);
    // Schließen der App zählt wie Verlassen der Seite
    const verdeckt = () => {
      if (document.visibilityState === 'hidden') void allesLoeschen();
    };
    document.addEventListener('visibilitychange', verdeckt);
    void metaLaden().then((m) => (meta = m), () => {});
    return () => {
      removeEventListener('online', netz);
      removeEventListener('offline', netz);
      document.removeEventListener('visibilitychange', verdeckt);
      clearInterval(takt);
      void allesLoeschen();
    };
  });

  // neue Einträge und Übertragungen rechnen sofort mit der aktuellen Zeit
  $effect(() => {
    void zustand.letzterSync;
    void zustand.letzte;
    jetzt = Date.now();
  });
</script>

<svelte:head><title>Mehr</title></svelte:head>

<main>
  <Kopf zurueck="/" titel="Mehr" />

  <dl class="karte">
    <div><dt>Übertragen</dt><dd>{zustand.letzterSync ? relativeZeit(zustand.letzterSync, jetzt) : 'noch nie'}</dd></div>
    {#if zustand.offen}
      <div><dt>{zustand.wartetAufNetz || !online ? 'Wartet auf Netz' : 'Noch zu übertragen'}</dt><dd>{wartend}</dd></div>
    {/if}
    <div><dt>Punkte</dt><dd>{zahl(zustand.auswertung?.punkte ?? 0)}</dd></div>
    <div><dt>Neue Kennzeichen</dt><dd>{zahl(ausNeuen)} von {zahl(moeglich)}</dd></div>
    <div><dt>Wiedergesehen</dt><dd>+{zahl((zustand.auswertung?.punkte ?? 0) - ausNeuen)}</dd></div>
  </dl>

  <div class="karte fundort">
    <span class="text">
      <strong id="fundort-titel">Fundort merken</strong>
      <span id="fundort-satz">Speichert nur den Kreis, nie den genauen Standort.</span>
    </span>
    <Knopf art="schalter" aktiv={fundortAn} disabled={schaltet} aria-labelledby="fundort-titel" aria-describedby="fundort-satz" onclick={() => void schalten()} />
  </div>
  {#if nichtErlaubt || zustand.fundort === 'verweigert'}
    <p class="satz" role="alert">Der Standort ist nicht erlaubt. Du erlaubst ihn in den Einstellungen des Browsers bei den Berechtigungen für diese Seite.</p>
  {/if}
  {#if mitOrten}
    <div class="links"><Knopf art="text" onclick={() => void fundorteLoeschen()}>Alle Fundorte löschen</Knopf></div>
  {/if}

  <a class="karte hilfe" href="/hilfe">Kennzeichen erklärt<span aria-hidden="true">›</span></a>

  <h2>Mitsammeln</h2>
  <div class="karte mitsammeln"><Mitsammeln /></div>

  <h2 id="spiele">Spiele beim Eintragen</h2>
  <div class="karte"><SpieleEinstellungen /></div>

  {#if eintraege.length}
    <h2>Letzte Einträge</h2>
    <ul class="karte">
      {#each eintraege as s (s.id)}
        <li>
          <Schild code={s.code} groesse="mini" />
          <span class={['wann', { weg: vorgemerkt.includes(s.id) }]}>{wann(s.am, s.ort)}</span>
          {#if vorgemerkt.includes(s.id)}
            <Knopf art="text" onclick={() => vergessen(s.id)}>Rückgängig<span class="nur-vorlesen">{s.code} nicht löschen</span></Knopf>
          {:else}
            <Knopf art="text" onclick={() => loeschen(s.id)}>Löschen<span class="nur-vorlesen">{s.code}</span></Knopf>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  <h2>So gibt es Punkte</h2>
  <div class="karte punkte"><PunkteErklaerung /></div>

  <h2>Quellen</h2>
  <p class="quellen">
    {#each meta?.quellen ?? [] as q (q.was)}{q.was}: {q.text}.{' '}{/each}Ortstexte: Wikipedia, <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>.
    Schriften: Barlow, <a href="/lizenzen/barlow-ofl.txt" target="_blank">SIL Open Font License 1.1</a>.
  </p>

  <div class="unten">
    <p role="status" class="satz">{hinweis}</p>
    <div class="paar">
      <Knopf art="rand" disabled={laedt} onclick={() => void sicherung()}>Sicherung laden</Knopf>
      <Knopf onclick={() => void abmelden()}>Abmelden</Knopf>
    </div>
  </div>
</main>

<style>
  .nur-vorlesen { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  main {
    display: flex; flex-direction: column; min-height: 100dvh;
    padding: calc(16px + env(safe-area-inset-top)) var(--rand) calc(24px + env(safe-area-inset-bottom));
  }
  .karte { margin: 0; border-radius: 20px; background: var(--flaeche); }
  .punkte { padding: 14px 16px; }
  .mitsammeln { display: flex; flex-direction: column; gap: 12px; padding: 14px 16px; }
  .hilfe { display: flex; justify-content: space-between; align-items: center; min-height: 56px; margin-top: 12px; padding: 0 16px; color: var(--tinte); font-size: 17px; font-weight: 600; text-decoration: none; }
  dl { padding: 4px 16px; }
  dl div { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 56px; font-size: 17px; }
  dt { font-weight: 600; }
  dd { margin: 0; color: var(--text-2); text-align: right; }
  dl.karte { margin-top: 16px; }
  .fundort { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 10px 16px; }
  .text { flex: 1; display: flex; flex-direction: column; gap: 2px; font-size: 14px; line-height: 1.35; color: var(--text-2); }
  .text strong { font-size: 17px; font-weight: 600; line-height: normal; color: var(--tinte); }
  .links { display: flex; margin-top: 4px; }
  .satz { margin: 8px 0 0; font-size: 15px; line-height: 1.4; color: var(--text-2); }
  .satz:empty { margin: 0; }
  h2 { margin: 12px 0 8px; font: 700 25px/1.1 var(--schrift-schild); }
  ul { padding: 6px 16px; list-style: none; }
  li { display: flex; align-items: center; gap: 10px; min-height: 60px; }
  li :global(.knopf) { padding: 0 8px; }
  .wann { flex: 1; min-width: 0; font-size: 16px; }
  .weg { color: var(--text-3); text-decoration: line-through; }
  h2 + .quellen { margin-top: -2px; }
  .quellen a { display: inline-block; padding: 11px 0; margin: -11px 0; color: var(--blau); }
  ul + h2 { margin-top: 20px; }
  .quellen { margin-bottom: 0; font-size: 15px; line-height: 1.5; color: var(--text-2); overflow-wrap: anywhere; }
  .unten { margin-top: auto; padding-top: 16px; }
  .paar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: 8px; }
</style>
