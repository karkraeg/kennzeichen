<script lang="ts">
  // Regeln wie in docs/04-spielregeln.md: logarithmisch zwischen dem häufigsten und dem seltensten Kennzeichen
  const STUFEN = [['2,7 Millionen (Berlin)', '1 Punkt'], ['500.000', '4 Punkte'], ['100.000', '7 Punkte'], ['10.000', '12 Punkte'], ['1.000', '16 Punkte'], ['unter 200', '20 Punkte']];
</script>

<div class="erklaerung">
  <p>Je seltener ein Kennzeichen auf der Straße ist, desto mehr Punkte bringt es: 1 bis 20. Halb so viele Fahrzeuge sind gut ein Punkt mehr.</p>
  <table>
    <thead><tr><th scope="col">Fahrzeuge</th><th scope="col">Wert</th></tr></thead>
    <tbody>{#each STUFEN as [fahrzeuge, wert] (wert)}<tr><td>{fahrzeuge}</td><td>{wert}</td></tr>{/each}</tbody>
  </table>
  <p>Den vollen Wert gibt es beim ersten Fund. Danach gibt es 1 Punkt für jeden weiteren Tag, an dem du es siehst.</p>
  <p>M, HH, WI, EU und DN stehen an vielen Miet- und Firmenwagen und bringen immer nur 1 Punkt.</p>
  <p>Wie viele Fahrzeuge es je Kennzeichen gibt, ist meist geschätzt. Deine Punktzahl steht unter „Mehr“.</p>
</div>

<style>
  .erklaerung { font-size: 16px; line-height: 1.45; }
  p { margin: 0 0 10px; }
  p:last-child { margin: 0; }
  table { width: 100%; margin: 0 0 10px; border-collapse: collapse; }
  th, td { padding: 4px 0; border-bottom: 1px solid var(--linie); text-align: left; }
  th:last-child, td:last-child { text-align: right; }
</style>
