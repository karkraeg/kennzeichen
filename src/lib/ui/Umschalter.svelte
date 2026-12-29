<script lang="ts">
  // Die beiden Spiele hinter dem Reiter „Spiele“
  let { aktiv }: { aktiv: 'satz' | 'raten' } = $props();
</script>

<nav aria-label="Spiele">
  <a href="/satzspiel" data-sveltekit-replacestate aria-current={aktiv === 'satz' ? 'page' : undefined}>Sätze</a>
  <a href="/raten" data-sveltekit-replacestate aria-current={aktiv === 'raten' ? 'page' : undefined}>Raten</a>
  <a class="einstellen" href="/mehr#spiele">Einstellen</a>
</nav>

<style>
  nav { display: flex; gap: 8px; margin-top: 12px; }
  a { display: inline-flex; align-items: center; justify-content: center; min-width: 80px; min-height: 44px; padding: 0 16px; border-radius: 22px; background: var(--flaeche-2); color: var(--tinte); font-size: 16px; font-weight: 600; text-decoration: none; }
  a.einstellen { margin-left: auto; background: transparent; color: var(--text-2); padding: 0 4px; }
  a[aria-current='page'] { background: var(--tinte); color: var(--flaeche); }
</style>
