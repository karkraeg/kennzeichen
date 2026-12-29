<script lang="ts">
  // Regeln nach der Fahrzeug-Zulassungsverordnung (FZV): §§ 9, 41, 42, 45 und Anlagen 1 und 2
  import Kopf from '#lib/ui/Kopf.svelte';
  import Schild from '#lib/ui/Schild.svelte';

  const ARTEN = [
    ['E', 'am Ende', 'Elektroauto oder manche Plug-in-Hybride.'],
    ['H', 'am Ende', 'Oldtimer: mindestens 30 Jahre alt und weitgehend im Originalzustand.'],
    ['04–10', 'Monate rechts', 'Saisonkennzeichen: Das Fahrzeug darf nur in diesen Monaten fahren, hier April bis Oktober.'],
    ['grün', 'grüne Schrift', 'Von der Kfz-Steuer befreit, zum Beispiel Traktoren und manche Anhänger.'],
    ['06', 'rote Schrift', 'Werkstätten und Händler: Probe- und Überführungsfahrten.'],
    ['07', 'rote Schrift', 'Sammlung alter Fahrzeuge.'],
    ['03 / 04', 'gelbes Feld rechts', 'Kurzzeitkennzeichen: für wenige Tage, das Ablaufdatum steht darauf.'],
    ['Ausfuhr', 'rotes Feld rechts', 'Das Fahrzeug verlässt Deutschland für immer, mit Ablaufdatum.']
  ];
  const SONDER = [
    ['Y', 'Bundeswehr'],
    ['X', 'Nato-Hauptquartiere in Deutschland'],
    ['BP', 'Bundespolizei'],
    ['THW', 'Technisches Hilfswerk'],
    ['BD', 'Bundestag, Bundesrat, Bundesregierung und weitere Bundesbehörden'],
    ['BW', 'Wasserstraßen- und Schifffahrtsverwaltung des Bundes'],
    ['0', 'Diplomaten und internationale Organisationen'],
    ['NRW', 'Landesregierung, Landtag und Polizei in Nordrhein-Westfalen; andere Länder haben eigene, etwa BWL oder LSA']
  ];
</script>

<svelte:head><title>Hilfe</title></svelte:head>

<main>
  <Kopf zurueck="/mehr" zurueckText="Zurück zu Mehr" titel="Kennzeichen erklärt" />

  <h2>So ist eins aufgebaut</h2>
  <div class="karte">
    <div class="beispiel"><Schild code="OS AB 123" groesse="gross" /></div>
    <dl>
      <div><dt>OS</dt><dd>Unterscheidungszeichen: Wo das Fahrzeug zugelassen ist. 1 bis 3 Buchstaben. Nur das sammelst du.</dd></div>
      <div><dt>Plaketten</dt><dd>Dazwischen klebt das Siegel der Zulassungsstelle, hinten am Auto auch die Plakette für die Hauptuntersuchung.</dd></div>
      <div><dt>AB 123</dt><dd>Erkennungsnummer: 1 oder 2 Buchstaben und 1 bis 4 Ziffern. Umlaute gibt es hier nicht.</dd></div>
    </dl>
  </div>

  <h2>1, 2 oder 3 Buchstaben?</h2>
  <div class="karte">
    <dl>
      <div><dt>1</dt><dd>Meist große Städte: B Berlin, M München, K Köln. Kurz vorne lässt hinten mehr Platz für viele Fahrzeuge.</dd></div>
      <div><dt>2</dt><dd>Städte und Kreise, zum Beispiel OS für Stadt und Landkreis Osnabrück.</dd></div>
      <div><dt>3</dt><dd>Oft Landkreise oder frühere Kreise, die ihr altes Zeichen wiederbekommen haben, wie MEL für Melle.</dd></div>
    </dl>
    <p>Das ist eine Faustregel, kein Gesetz.</p>
  </div>

  <h2>Besondere Arten</h2>
  <ul class="karte">
    {#each ARTEN as [zeichen, wo, text] (zeichen)}
      <li><strong>{zeichen}</strong><span><em>{wo}.</em> {text}</span></li>
    {/each}
  </ul>

  <h2>Besondere Zeichen vorne</h2>
  <ul class="karte">
    {#each SONDER as [zeichen, text] (zeichen)}
      <li><strong>{zeichen}</strong><span>{text}</span></li>
    {/each}
  </ul>
  <p class="fuss">Diese Sonderzeichen kannst du nicht sammeln.</p>
</main>

<style>
  main { padding: calc(16px + env(safe-area-inset-top)) var(--rand) calc(24px + env(safe-area-inset-bottom)); }
  h2 { margin: 20px 0 8px; font: 700 25px/1.1 var(--schrift-schild); }
  .karte { margin: 0; padding: 8px 16px; border-radius: 20px; background: var(--flaeche); font-size: 16px; line-height: 1.45; }
  .beispiel { display: flex; justify-content: center; padding: 10px 0; }
  dl { margin: 0; }
  dl div { padding: 8px 0; }
  dt { font: 700 24px/1.2 var(--schrift-schild); }
  dd { margin: 0; }
  p { margin: 4px 0 8px; color: var(--text-2); }
  ul { list-style: none; }
  li { display: flex; gap: 12px; padding: 8px 0; }
  li strong { flex: none; width: 70px; font: 700 22px/1.2 var(--schrift-schild); }
  em { font-style: normal; font-weight: 600; }
  .fuss { font-size: 15px; }
</style>
