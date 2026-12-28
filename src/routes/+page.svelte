<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { karteLaden } from '#lib/client/stammdaten.ts';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import { indexieren } from '#lib/domain/auswertung.ts';
  import { relativeZeit, zahl } from '#lib/domain/format.ts';
  import type { Karte as Kartendaten } from '#lib/domain/typen.ts';
  import Karte from '#lib/ui/Karte.svelte';
  import Leiste from '#lib/ui/Leiste.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';
  import Schild from '#lib/ui/Schild.svelte';

  let daten = $state.raw<Kartendaten>();
  onMount(() => {
    // Ohne Umrisse bleibt nur die Fläche leer, alles andere funktioniert.
    karteLaden().then((k) => (daten = k), () => {});
  });

  const stamm = $derived(zustand.stammdaten!);
  const index = $derived(indexieren(stamm));
  const gesammelt = $derived(zustand.auswertung?.gesammelt ?? 0);
  const gesamt = $derived(stamm.kuerzel.length);

  const neu = $derived.by(() => {
    const kreise = new Set<string>();
    const altkreise = new Set<string>();
    const punkte: { x: number; y: number }[] = [];
    for (const code of zustand.auswertung?.neu ?? []) {
      const k = index.kuerzel.get(code);
      if (!k) continue;
      if (k.altkreis && daten?.altkreise[k.altkreis]) altkreise.add(k.altkreis);
      else if (k.haupt) for (const ags of k.kreise) kreise.add(ags);
      else punkte.push(k.punkt);
    }
    return { kreise: [...kreise], altkreise: [...altkreise], punkte };
  });

  const zuletzt = $derived.by(() => {
    const s = zustand.letzte[0];
    if (!s) return null;
    const k = index.kuerzel.get(s.code)!;
    const zeit = relativeZeit(s.am, Date.now());
    const was = zustand.auswertung?.zaehler[s.code] === 1 ? 'entdeckt' : 'gesehen';
    return { code: k.code, name: k.name, wann: `${zeit[0]!.toUpperCase()}${zeit.slice(1)} ${was}` };
  });

  /** Am häufigsten gesehenes Kürzel des Kreises, sonst sein Hauptkürzel. */
  function oeffnen(ags: string) {
    const zaehler = zustand.auswertung?.zaehler ?? {};
    const [bestes] = (index.kreise.get(ags)?.kuerzel ?? [])
      .map((code) => index.kuerzel.get(code))
      .filter((k) => k !== undefined)
      .sort((a, b) => (zaehler[b.code] ?? 0) - (zaehler[a.code] ?? 0) || Number(b.haupt) - Number(a.haupt) || a.code.localeCompare(b.code, 'de'));
    if (bestes) void goto(`/steckbrief?k=${encodeURIComponent(bestes.code)}`);
  }
</script>

<svelte:head><title>Karte</title></svelte:head>

<main class={{ 'mit-meldung': zustand.anmeldungNoetig }}>
  <div class="titelzeile">
    <h1><b>{zahl(gesammelt)}</b> <span>von {zahl(gesamt)} Kennzeichen</span></h1>
    <a class="mehr" href="/mehr" aria-label="Mehr: Konto, Quellen und Einstellungen">
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9" /><circle cx="16" cy="7" r="2.5" /><circle cx="8" cy="17" r="2.5" /></svg>
    </a>
  </div>
  <div class="kartenplatz">
    {#if daten}
      <Karte {daten} kreise={stamm.kreise} farben={zustand.auswertung?.kreisStufen} {neu} onAuswahl={oeffnen}
        beschreibung="{gesammelt} von {gesamt} Kennzeichen gesammelt" />
    {/if}
  </div>
  <div class="unten">
    {#if zuletzt}
      <a class="zuletzt" href="/steckbrief?k={encodeURIComponent(zuletzt.code)}">
        <Schild code={zuletzt.code} />
        <span class="text"><strong>{zuletzt.name}</strong><small>{zuletzt.wann}</small></span>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 4l6 6-6 6" /></svg>
      </a>
    {:else}
      <Meldung art="feld" href="/eintragen">Trag dein erstes Kennzeichen ein</Meldung>
    {/if}
  </div>
</main>
<Leiste aktiv="karte" />

<style>
  main { display: flex; flex-direction: column; height: 100dvh; padding: calc(28px + env(safe-area-inset-top)) var(--rand) calc(var(--leiste) + env(safe-area-inset-bottom) + 20px); } /* 20 px: der Plus-Knopf ragt über die Leiste */
  .mit-meldung { height: calc(100dvh - 44px - env(safe-area-inset-top)); }
  .titelzeile { display: flex; justify-content: space-between; align-items: flex-end; gap: 8px; }
  h1 { margin: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 8px; font-family: var(--schrift-schild); line-height: 0.9; }
  h1 b { font-size: 72px; letter-spacing: -0.01em; }
  h1 span { font-size: 22px; font-weight: 600; color: var(--text-3); }
  .mehr { flex: none; width: 44px; height: 44px; margin: 0 -8px 2px 0; display: grid; place-items: center; color: var(--tinte); }
  .kartenplatz { flex: 0 1 506px; height: 506px; min-height: 0; margin-top: 18px; }
  .unten { display: grid; flex: none; margin-top: 12px; }
  .zuletzt { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 18px; background: var(--flaeche); color: var(--tinte); text-decoration: none; }
  .zuletzt > svg { flex: none; color: var(--text-3); }
  .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
  .text strong { font-size: 17px; font-weight: 600; }
  .text small { font-size: 14px; color: var(--text-3); }
  /* Tablet: Die Karte füllt die Höhe */
  @media (min-width: 700px) and (min-height: 600px) {
    .kartenplatz { flex: 1 1 0; height: auto; }
  }
</style>
