<script lang="ts">
  import { onMount } from 'svelte';
  import type { Treffer } from '#lib/client/zustand.svelte.ts';
  import { zahl } from '#lib/domain/format.ts';
  import type { Stammdaten } from '#lib/domain/typen.ts';
  import Feier from '#lib/ui/Feier.svelte';
  import Knopf from '#lib/ui/Knopf.svelte';
  import Meldung from '#lib/ui/Meldung.svelte';
  import Schild from '#lib/ui/Schild.svelte';
  import Stufenbalken from '#lib/ui/Stufenbalken.svelte';
  import Zeichen from '#lib/ui/Zeichen.svelte';

  type Props = {
    treffer: Treffer;
    stammdaten: Stammdaten;
    gesperrt: boolean;
    onNaechstes: () => void;
    onRueckgaengig: () => void;
    onAnsage: (text: string) => void;
  };
  let { treffer, stammdaten, gesperrt, onNaechstes, onRueckgaengig, onAnsage }: Props = $props();

  const code = $derived(treffer.sichtung.code);
  const kuerzel = $derived(stammdaten.kuerzel.find((k) => k.code === code)!);
  const stand = $derived(treffer.nachher.zaehler[code] ?? 0);
  const titel = $derived(
    !treffer.vorher.zaehler[code] ? 'Neu in der Sammlung!'
    : stand === 5 ? `Silber für ${kuerzel.name}!`
    : stand === 25 ? `Gold für ${kuerzel.name}!`
    : `Schon wieder ${kuerzel.name}!`
  );
  const wo = $derived(kuerzel.name === kuerzel.land ? kuerzel.name : `${kuerzel.name}, ${kuerzel.land}`);
  const punkte = $derived(
    treffer.punkte <= 0 ? 'Heute schon gezählt' : treffer.punkte === 1 ? '+1 Punkt' : `+${zahl(treffer.punkte)} Punkte`
  );

  const feiern = $derived(treffer.neueErfolge.length > 0 || (treffer.punkte > 0 && (stand === 5 || stand === 25)));

  let ueberschrift: HTMLHeadingElement;
  onMount(() => {
    window.scrollTo(0, 0);
    ueberschrift.focus({ preventScroll: true });
    onAnsage([titel, `${code}, ${wo}.`, `${punkte}.`, ...treffer.neueErfolge.map((e) => `Erfolg: ${e.name}.`)].join(' '));
  });
</script>

<main class={{ gesperrt }}>
  {#if feiern}<Feier />{/if}
  <div class="rueck"><Knopf art="text" onclick={onRueckgaengig}>Rückgängig</Knopf></div>
  <div class="mitte"><Schild {code} groesse="treffer" /></div>
  <h1 bind:this={ueberschrift} tabindex="-1">{titel}</h1>
  <p class="wo">{wo}</p>
  <div class="punkte">{punkte}</div>
  {#each treffer.neueErfolge as e (e.id)}
    <div class="erfolg">
      <Meldung art="erfolg" href="/erfolge">
        {#snippet zeichen()}<Zeichen zeichen={e.erfolg.zeichen} aufschrift={e.erfolg.aufschrift} groesse={64} />{/snippet}
        {e.name}
      </Meldung>
    </div>
  {/each}
  <div class="stufe"><Stufenbalken {stand} /></div>
  <div class="paar">
    <Knopf art="rand" href="/steckbrief?k={encodeURIComponent(code)}">Steckbrief</Knopf>
    <Knopf art="weiss" onclick={onNaechstes}>Nächstes</Knopf>
  </div>
</main>

<style>
  main {
    position: relative; display: flex; flex-direction: column; min-height: 100dvh; background: var(--blaugrund); color: var(--auf-blau);
    padding: calc(24px + env(safe-area-inset-top)) var(--rand) calc(24px + env(safe-area-inset-bottom));
  }
  .rueck { position: absolute; z-index: 1; right: 4px; top: env(safe-area-inset-top); }
  .rueck :global(.knopf) { color: var(--auf-blau); }
  main :global(:focus-visible) { outline-color: var(--auf-blau); }
  /* „Nächstes“ bleibt ein weißer Knopf mit dunkler Schrift */
  .paar :global(.knopf.weiss) { background: #fff; color: #0e1522; }
  .mitte { align-self: center; margin-top: 24px; }
  h1 { margin: 34px 0 0; font: 700 52px/0.98 var(--schrift-schild); text-wrap: balance; overflow-wrap: anywhere; outline: 0; }
  .wo { margin: 10px 0 0; font-size: 18px; line-height: 1.4; }
  .punkte {
    align-self: flex-start; margin-top: 18px; padding: 8px 16px; border-radius: 12px; background: var(--gelb); color: var(--auf-gelb);
    font: 700 30px/1.1 var(--schrift-schild);
  }
  .erfolg { display: grid; margin-top: 12px; animation: stempel 0.6s cubic-bezier(0.2, 1.6, 0.4, 1) 0.25s backwards; }
  @keyframes stempel { from { transform: scale(0.3) rotate(-8deg); opacity: 0; } }
  .stufe { margin-top: 28px; }
  .erfolg + .stufe { margin-top: 12px; }
  .paar { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-top: auto; padding-top: 24px; }
  .gesperrt :global(a), .gesperrt :global(button) { pointer-events: none; }

  @media (max-height: 720px) {
    .mitte { margin-top: 20px; }
    h1 { margin-top: 22px; font-size: 44px; }
    .punkte { margin-top: 12px; }
    .stufe { margin-top: 16px; }
    .paar { padding-top: 16px; }
  }
</style>
