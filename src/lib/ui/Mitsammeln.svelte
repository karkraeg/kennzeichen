<script lang="ts">
  import { einladungsAdresse } from '#lib/client/einladung.ts';
  import Knopf from './Knopf.svelte';
  import QrCode from './QrCode.svelte';

  let adresse = $state('');
  let hinweis = $state('');

  async function post(pfad: string) {
    hinweis = '';
    try {
      const antwort = await fetch(pfad, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      if (antwort.ok) return await antwort.json();
      hinweis = antwort.status === 401 ? 'Dafür musst du dich neu anmelden.' : 'Das hat nicht geklappt.';
    } catch {
      hinweis = 'Dafür braucht die App Netz.';
    }
    return null;
  }

  async function einladen() {
    const daten = await post('/api/einladung');
    if (daten) adresse = einladungsAdresse(location.origin, daten.token);
  }

  async function abmelden() {
    if (!confirm('Alle anderen Handys entfernen? Sie können dann nicht mehr mitsammeln.')) return;
    const daten = await post('/api/geraete/abmelden');
    if (!daten) return;
    adresse = '';
    hinweis = daten.abgemeldet === 1 ? '1 Handy entfernt.' : `${daten.abgemeldet} Handys entfernt.`;
  }
</script>

<p>Wer den Code scannt, sammelt in eurer Sammlung mit, ohne Name und Kennwort. Er sieht und ändert dann alles.</p>
{#if adresse}
  <QrCode text={adresse} name="QR-Code mit der Einladung" />
  <p>Mit der Kamera scannen. Der Code gilt einmal und 10 Minuten.</p>
{/if}
<Knopf onclick={() => void einladen()}>{adresse ? 'Neuen Code zeigen' : 'Einladen'}</Knopf>
<Knopf art="text" onclick={() => void abmelden()}>Andere Handys entfernen</Knopf>
<p role="status">{hinweis}</p>

<style>
  p { margin: 0; font-size: 15px; line-height: 1.4; color: var(--text-2); }
  p:empty { display: none; }
</style>
