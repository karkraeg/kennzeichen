<script lang="ts">
  import { SPIELE, spiele } from '#lib/client/spiele.svelte.ts';
  import Knopf from './Knopf.svelte';
</script>

<div class="spiele">
  {#each SPIELE as s (s.id)}
    <div class="zeile">
      <span class="text"><strong id="spiel-{s.id}">{s.name}</strong><span id="spiel-{s.id}-text">{s.text}</span></span>
      <Knopf art="schalter" aktiv={spiele.an.includes(s.id)} aria-labelledby="spiel-{s.id}" aria-describedby="spiel-{s.id}-text"
        onclick={() => spiele.schalten(s.id, !spiele.an.includes(s.id))} />
    </div>
  {/each}
</div>

<style>
  .spiele { padding: 4px 16px; }
  .zeile { display: flex; align-items: center; gap: 12px; min-height: 64px; padding: 6px 0; }
  .text { flex: 1; display: flex; flex-direction: column; gap: 2px; font-size: 14px; line-height: 1.35; color: var(--text-2); }
  strong { font-size: 17px; font-weight: 600; color: var(--tinte); }
</style>
