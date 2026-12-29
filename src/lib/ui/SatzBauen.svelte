<script lang="ts">
  import { satzPruefen } from '#lib/domain/satz.ts';
  import { zustand } from '#lib/client/zustand.svelte.ts';
  import Knopf from './Knopf.svelte';

  // Ein Wort je Buchstabe. Für ein neues Schild über {#key} neu erzeugen.
  let { schild, onBehalten }: { schild: string; onBehalten: () => void } = $props();

  const buchstaben = $derived([...schild.replace(' ', '')]);
  let woerter = $state<string[]>([]);
  let speicherfehler = $state(false);
  let speichert = false;
  let liste = $state<HTMLElement>();

  const pruefung = $derived(satzPruefen(schild, buchstaben.map((_, i) => woerter[i] ?? '')));
  const passt = $derived(buchstaben.length > 0 && pruefung.gueltig);
  // Je Feld einzeln geprüft, damit schon fertige Wörter gelb werden.
  const richtig = $derived(buchstaben.map((b, i) => satzPruefen(b, [woerter[i] ?? '']).gueltig));
  const meldung = $derived.by(() => {
    if (speicherfehler) return 'Speichern ging nicht.';
    if (pruefung.gueltig) return 'Passt! Alle Anfangsbuchstaben stimmen.';
    const i = pruefung.fehltBei;
    return /\S\s+\S/.test(woerter[i] ?? '') ? 'Nur ein Wort je Buchstabe.' : `Hier fehlt noch ein Wort mit ${buchstaben[i]}.`;
  });

  async function behalten() {
    if (!passt || speichert) return;
    speichert = true;
    try {
      await zustand.satzBehalten(schild.split(' ')[0]!, woerter.map((w) => w.trim()).join(' '));
      onBehalten();
    } catch {
      speicherfehler = true;
    } finally {
      speichert = false;
    }
  }

  function weiter(e: KeyboardEvent, i: number) {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault();
    if (i + 1 < buchstaben.length) liste?.querySelectorAll('input')[i + 1]?.focus();
    else void behalten();
  }
</script>

<div class="woerter" bind:this={liste}>
  {#each buchstaben as buchstabe, i (i)}
    <label class={{ richtig: richtig[i] }}>
      <span aria-hidden="true">{buchstabe}</span>
      <input
        bind:value={() => woerter[i] ?? '', (w) => (woerter[i] = w)}
        oninput={() => (speicherfehler = false)}
        onkeydown={(e) => weiter(e, i)}
        aria-label="Wort mit {buchstabe}"
        maxlength="38"
        autocomplete="off"
        autocapitalize="off"
        enterkeyhint={i + 1 < buchstaben.length ? 'next' : 'done'}
      />
    </label>
  {/each}
</div>
<p class="meldung" aria-live="polite">{meldung}</p>
<Knopf art="blau" groesse="mittel" class="behalten" disabled={!passt} onclick={behalten}>Satz behalten</Knopf>

<style>
  .woerter { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
  label {
    display: flex; flex: none; height: 58px; overflow: hidden; border: 2.5px solid var(--offen); border-radius: 14px;
    background: var(--flaeche); color: var(--tinte);
  }
  label:focus-within { outline: 3px solid var(--blau); outline-offset: 2px; }
  span {
    display: grid; place-items: center; flex: none; width: 60px; font: 700 38px/1 var(--schrift-schild);
    background: color-mix(in srgb, var(--flaeche-2) 70%, var(--flaeche));
  }
  .richtig { border-color: var(--tinte); }
  .richtig span { background: var(--gelb); color: var(--auf-gelb); }
  input { flex: 1; width: 100%; min-width: 0; border: 0; outline: 0; padding: 0 14px; background: transparent; font-size: 22px; font-weight: 500; }
  .meldung { min-height: 22px; margin: 12px 0 0; font-size: 16px; font-weight: 500; color: var(--text-2); }
  :global(.knopf.behalten) { flex: none; margin-top: 8px; }
  :global(.knopf.behalten:disabled) { background: color-mix(in srgb, var(--text-3) 80%, var(--offen)); }

  @media (max-height: 700px) {
    .woerter { gap: 6px; margin-top: 10px; }
    label { height: 48px; }
    span { font-size: 32px; }
    .meldung { margin-top: 8px; }
    :global(.knopf.behalten) { height: 52px; margin-top: 6px; }
  }
</style>
