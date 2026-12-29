<script lang="ts">
  // Konfetti, rein schmückend. Ohne Bewegung (prefers-reduced-motion) bleibt es unsichtbar.
  const FARBEN = ['var(--gelb)', '#ffffff', '#9db9f5', '#ff7f75', '#4fc7a4'];
  const teile = Array.from({ length: 48 }, (_, i) => ({
    links: (i * 37) % 100,
    spaeter: (i % 12) * 0.07,
    dauer: 1.6 + (i % 5) * 0.25,
    drift: ((i * 53) % 120) - 60,
    farbe: FARBEN[i % FARBEN.length]
  }));
</script>

<div class="feier" aria-hidden="true">
  {#each teile as t, i (i)}
    <span style:left="{t.links}%" style:background={t.farbe} style:animation-delay="{t.spaeter}s" style:animation-duration="{t.dauer}s" style:--drift="{t.drift}px"></span>
  {/each}
</div>

<style>
  .feier { position: fixed; inset: 0; z-index: 2; overflow: hidden; pointer-events: none; }
  span { position: absolute; top: -16px; width: 9px; height: 15px; border-radius: 2px; opacity: 0; animation: fallen linear 2 both; }
  @keyframes fallen {
    0% { opacity: 1; transform: translate(0, 0) rotate(0); }
    100% { opacity: 1; transform: translate(var(--drift), 105vh) rotate(620deg); }
  }
</style>
