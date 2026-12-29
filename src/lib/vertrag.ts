// Vertrag zwischen Gerät und Server, siehe docs/05-api-sync.md. Änderungen nur durch die Hauptsitzung.
import { z } from 'zod';

const code = z.string().regex(/^[A-ZÄÖÜ]{1,3}$/);
const geloescht = z.union([z.literal(0), z.literal(1)]);
const am = z.number().int().min(Date.UTC(2020, 0, 1));

export const SichtungDaten = z.object({ id: z.uuid(), code, am, tag: z.iso.date(), ort: z.string().regex(/^\d{5}$/).nullable(), geloescht });
export const SatzDaten = z.object({ id: z.uuid(), code, text: z.string().trim().min(1).max(200), am, geloescht });

/** Hülle der Anfrage. Einzelne Datensätze prüft der Server getrennt, damit ein kaputter nicht alle blockiert. */
export const SyncAnfrage = z.object({ seit: z.number().int().min(0), sichtungen: z.array(z.unknown()), saetze: z.array(z.unknown()) });

export const SyncAntwort = z.object({
  rev: z.number().int().min(0),
  sichtungen: z.array(SichtungDaten),
  saetze: z.array(SatzDaten),
  mehr: z.boolean(),
  abgelehnt: z.array(z.object({ id: z.string(), grund: z.string() }))
});

export const Anmeldung = z.object({ name: z.string().trim().min(2).max(40), kennwort: z.string().min(1).max(200) });
export const EinladungAnnehmen = z.object({ token: z.string().min(20).max(100) });
export const Konto = z.object({ id: z.number().int(), name: z.string(), heimat: z.string().length(5) });

export const FEHLER = ['ungueltig', 'nicht_angemeldet', 'zu_viele_versuche', 'falsche_anmeldung', 'zu_gross', 'intern'] as const;
export type Fehler = { fehler: (typeof FEHLER)[number]; text: string };
export const SYNC_MAX = 500;
export const SYNC_SEITE = 1000;
