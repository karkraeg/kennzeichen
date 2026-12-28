<script lang="ts">
  import type { Snippet } from 'svelte';

  // gross: Treffer (drei Stufen), kompakt: Steckbrief (Weg zur nächsten Stufe),
  // linie: Fortschritt eines Erfolgs ohne Karte
  type Props =
    | { art?: 'gross' | 'kompakt'; stand: number; ziel?: never; children?: Snippet }
    | { art: 'linie'; stand: number; ziel: number; children?: never };
  let { art = 'gross', stand, ziel, children }: Props = $props();

  const stufen = [
    { name: 'Bronze', ab: 1 },
    { name: 'Silber', ab: 5 },
    { name: 'Gold', ab: 25 }
  ];
  const naechste = $derived(stufen.findIndex((s) => stand < s.ab));
  const kommt = $derived(stufen[naechste]);
  const rest = $derived(kommt ? `noch ${kommt.ab - stand}× bis ${kommt.name}` : 'Gold erreicht');
  const felder = $derived(Math.min(kommt?.ab ?? 5, 5));
  const voll = $derived(kommt ? Math.floor((stand / kommt.ab) * felder) : felder);
  const farbe = $derived(`var(--stufe-${kommt ? Math.max(naechste + 1, 2) : 3})`);
</script>

{#if art === 'linie'}
  <div class="linie" aria-hidden="true"><div style:width="{Math.min(100, (stand / (ziel || 1)) * 100)}%"></div></div>
{:else}
  <div class="karte {art}">
    <div class="kopf"><strong>{stand}× gesehen</strong><span>{rest}</span></div>
    {#if art === 'gross'}
      <div class="stufen">
        {#each stufen as s, i (s.name)}
          <div class="stufe">
            <span class="feld"><span style:width={stand >= s.ab ? '100%' : '0%'} style:background="var(--stufe-{i + 1})"></span></span>
            <span class="name">{s.name} ab {s.ab}×</span>
          </div>
        {/each}
      </div>
    {:else}
      <div class="felder" style:grid-template-columns="repeat({felder}, minmax(0, 1fr))" role="img"
        aria-label={kommt ? `${stand} von ${kommt.ab} Sichtungen bis ${kommt.name}` : 'Gold erreicht'}>
        {#each { length: felder } as _, i (i)}<span style:background={i < voll ? farbe : undefined}></span>{/each}
      </div>
    {/if}
    {@render children?.()}
  </div>
{/if}

<style>
  .karte { display: flex; flex-direction: column; gap: 12px; padding: 16px; border-radius: 20px; background: var(--flaeche); color: var(--tinte); }
  .gross { padding: 18px; }
  .kopf { display: flex; justify-content: space-between; align-items: baseline; flex-wrap: wrap; gap: 0 8px; font-size: 17px; }
  .kopf strong { font-weight: 600; }
  .gross .kopf strong { font: 700 40px/1 var(--schrift-schild); }
  .gross .kopf span { font-weight: 600; }
  .stufen { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .stufe { display: flex; flex-direction: column; gap: 6px; }
  .feld, .feld span, .felder span { display: block; height: 12px; border-radius: 6px; }
  .feld { overflow: hidden; background: var(--stufe-0); }
  .name { font-size: 14px; color: var(--text-2); }
  .felder { display: grid; gap: 6px; }
  .felder span { background: var(--stufe-0); }
  .linie, .linie div { height: 8px; border-radius: 4px; }
  .linie { background: var(--stufe-0); }
  .linie div { background: var(--blau); }
</style>
