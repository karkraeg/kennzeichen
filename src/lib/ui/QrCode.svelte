<script lang="ts">
  import qrcode from 'qrcode-generator';

  let { text, name }: { text: string; name: string } = $props();

  const bild = $derived.by(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let pfad = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) pfad += `M${x} ${y}h1v1h-1z`;
    return { n, pfad };
  });
</script>

<!-- Weiß mit Rand und Schwarz auch im dunklen Modus, sonst lesen Kameras den Code nicht. -->
<svg role="img" aria-label={name} viewBox="-4 -4 {bild.n + 8} {bild.n + 8}" shape-rendering="crispEdges">
  <rect x="-4" y="-4" width={bild.n + 8} height={bild.n + 8} fill="white" />
  <path d={bild.pfad} fill="black" />
</svg>

<style>
  svg { display: block; width: min(100%, 300px); margin: 0 auto; border-radius: 12px; }
</style>
