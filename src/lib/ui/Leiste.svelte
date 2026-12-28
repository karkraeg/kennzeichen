<script lang="ts">
  // Feste Hauptnavigation. Seiten mit Leiste halten unten var(--leiste) frei.
  type Props = { aktiv?: 'karte' | 'sammlung' | 'erfolge' | 'satzspiel' };
  let { aktiv }: Props = $props();
</script>

{#snippet ziel(id: NonNullable<Props['aktiv']>, href: string, name: string)}
  <a class="ziel" {href} aria-current={aktiv === id ? 'page' : undefined}>
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {#if id === 'karte'}<path d="M9 4L3 6.5v14L9 18l6 2.500 6-2.500V4l-6 2.500z" /><path d="M9 4v14M15 6.500v14" />
      {:else if id === 'sammlung'}<rect x="3" y="5" width="18" height="6" rx="1.500" /><rect x="3" y="14" width="18" height="6" rx="1.500" />
      {:else if id === 'erfolge'}<path d="M12 3l9 9-9 9-9-9z" /><path d="M8.500 12l2.500 2.500 4.500-4.500" />
      {:else}<path d="M4 5h16v11H11l-5 4v-4H4z" /><path d="M8 9h8M8 12h5" />{/if}
    </svg>
    {name}
  </a>
{/snippet}

<nav aria-label="Hauptnavigation">
  {@render ziel('karte', '/', 'Karte')}
  {@render ziel('sammlung', '/sammlung', 'Sammlung')}
  <a class="plus" href="/eintragen" aria-label="Kennzeichen eintragen">
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16" /></svg>
  </a>
  {@render ziel('erfolge', '/erfolge', 'Erfolge')}
  {@render ziel('satzspiel', '/satzspiel', 'Satzspiel')}
</nav>

<style>
  nav {
    position: fixed; z-index: 10; left: 0; right: 0; bottom: 0; height: calc(var(--leiste) + env(safe-area-inset-bottom));
    padding: 8px max(8px, var(--rand) - 16px) 0; background: var(--flaeche); display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
    justify-items: center; align-items: start;
  }
  a { text-decoration: none; }
  .ziel {
    width: 100%; max-width: 72px; height: 54px; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 3px; color: var(--text-3); font-size: 13px; font-weight: 600;
  }
  .ziel[aria-current='page'] { color: var(--blau); }
  .plus {
    width: 64px; height: 64px; margin-top: -22px; display: grid; place-items: center; border: 3px solid var(--tinte);
    border-radius: 20px; background: var(--gelb); color: var(--auf-gelb);
  }
</style>
