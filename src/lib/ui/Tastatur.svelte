<script lang="ts">
  // Eigene Tastatur zum Eintragen, siehe docs/06-ui.md. Tasten, mit denen kein Kürzel weitergeht, sind aus.
  type Props = { moeglich: ReadonlySet<string>; loeschbar: boolean; onTaste: (b: string) => void; onLoeschen: () => void };
  let { moeglich, loeschbar, onTaste, onLoeschen }: Props = $props();

  const REIHEN = ['QWERTZUIOPÜ', 'ASDFGHJKLÖÄ', 'YXCVBNM'];
  /** Der Fokus bleibt im Eingabefeld, damit auch eine echte Tastatur weiter tippen kann */
  const behalteFokus = (e: MouseEvent) => e.preventDefault();
</script>

<div class="tastatur" role="group" aria-label="Tastatur">
  {#each REIHEN as reihe, i (reihe)}
    <div class="reihe">
      {#each reihe as b (b)}
        <button type="button" disabled={!moeglich.has(b)} onmousedown={behalteFokus} onclick={() => onTaste(b)}>{b}</button>
      {/each}
      {#if i === REIHEN.length - 1}
        <button type="button" class="weit" aria-label="Löschen" disabled={!loeschbar} onmousedown={behalteFokus} onclick={onLoeschen}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5h13v14H8l-6-7z" /><path d="M11 9l6 6M17 9l-6 6" /></svg>
        </button>
      {/if}
    </div>
  {/each}
</div>

<style>
  .tastatur { display: flex; flex-direction: column; gap: 8px; }
  .reihe { display: flex; justify-content: center; gap: 4px; }
  button {
    flex: 0 1 44px; min-width: 0; height: 50px; border: 0; border-radius: 7px; padding: 0; display: grid; place-items: center;
    background: var(--taste); color: var(--tinte); font: 600 26px/1 var(--schrift-schild);
    box-shadow: 0 1px 0 color-mix(in srgb, var(--tinte) 35%, transparent); touch-action: manipulation; cursor: pointer;
  }
  button:active:not(:disabled) { background: var(--flaeche-2); }
  button:disabled { opacity: 0.3; box-shadow: none; cursor: default; }
  .weit { flex: 0 1 62px; margin-left: 6px; }
  @media (max-height: 699px) {
    .tastatur { gap: 6px; }
    button { height: 44px; }
  }
  /* Tablet: größere Tasten */
  @media (min-width: 700px) and (min-height: 700px) {
    button { flex-basis: 56px; height: 62px; font-size: 32px; }
    .weit { flex-basis: 84px; }
  }
</style>
