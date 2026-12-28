// Darstellung von Zahlen und Zeiten. Die aktuelle Zeit kommt immer vom Aufrufer.
import type { Kuerzel } from './typen.ts';

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const zwei = (n: number) => String(n).padStart(2, '0');

/** Kalendertag des Geräts als JJJJ-MM-TT. */
export function lokalerTag(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
}

/** Ganze Zahl mit Tausenderpunkten. */
export function zahl(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** Amtliche Werte exakt, alle anderen „rund“ und auf Hunderter gerundet. */
export function fahrzeugzahl(bestand: number, art: Kuerzel['bestandArt']): string {
  return art === 'amtlich' ? zahl(bestand) : `rund ${zahl(Math.max(100, Math.round(bestand / 100) * 100))}`;
}

/** Abstand in Kalendertagen, unabhängig von der Zeitumstellung. */
function tageZwischen(am: number, jetzt: number): number {
  return Math.round((Date.parse(lokalerTag(jetzt)) - Date.parse(lokalerTag(am))) / 86_400_000);
}

/** „gerade eben“, „vor 2 Minuten“, „vor 3 Stunden“, „gestern“, „vor 5 Tagen“. */
export function relativeZeit(am: number, jetzt: number): string {
  const minuten = Math.floor((jetzt - am) / 60_000);
  if (minuten < 1) return 'gerade eben';
  if (minuten < 60) return minuten === 1 ? 'vor 1 Minute' : `vor ${minuten} Minuten`;
  const stunden = Math.floor(minuten / 60);
  if (stunden < 24) return stunden === 1 ? 'vor 1 Stunde' : `vor ${stunden} Stunden`;
  const tage = tageZwischen(am, jetzt);
  return tage <= 1 ? 'gestern' : `vor ${tage} Tagen`;
}

export function uhrzeit(ms: number): string {
  const d = new Date(ms);
  return `${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

/** „Heute, 14:32“, „Gestern, 09:05“, „3. Juli, 14:32“, in anderen Jahren mit Jahr. */
export function zeitpunkt(am: number, jetzt: number): string {
  const tage = tageZwischen(am, jetzt);
  const d = new Date(am);
  const jahr = d.getFullYear() === new Date(jetzt).getFullYear() ? '' : ` ${d.getFullYear()}`;
  const tag = tage === 0 ? 'Heute' : tage === 1 ? 'Gestern' : `${d.getDate()}. ${MONATE[d.getMonth()]}${jahr}`;
  return `${tag}, ${uhrzeit(am)}`;
}
