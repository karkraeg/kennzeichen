# Kennzeichen-PWA

Deutsche Kfz-Kürzel auf Autofahrten sammeln: Karte, Punkte nach Seltenheit, Steckbriefe, Erfolge, Satzspiel. Offline nutzbar, selbst gehostet.

![Karte](docs/mockups/png/01-karte.png)

## Umsetzen lassen

Voraussetzungen auf dem Server: Node ab 22.17, npm, git, Claude Code, für das Ausrollen Docker mit Compose.

```sh
unzip kennzeichen-pwa.zip && cd kennzeichen-pwa     # enthält das Git-Repo
npm ci && npm run build && npm test                # muss grün sein, bevor es losgeht
claude
```

In Claude Code dann:

```
/umsetzen
```

Der Befehl arbeitet die Pakete in `aufgaben/` in Wellen ab und verteilt sie an die Agenten in `.claude/agents/`. Nach einem Abbruch genügt derselbe Befehl, der Stand steht in `aufgaben/STATUS.md`. Mit `/umsetzen 2` läuft nur Welle 2.

## Inhalt

| Ordner | Inhalt |
| --- | --- |
| `docs/` | Spezifikation, Entscheidungen, Testvektoren, Mockups |
| `aufgaben/` | Arbeitspakete mit Abnahmekriterien |
| `data/` | Quellen und fertig gebaute Stammdaten |
| `src/`, `migrations/`, `tests/` | lauffähiges Grundgerüst |
| `deploy/` | Dockerfile, Compose für den Betrieb hinter Caddy, Sicherung |
| `.claude/` | Agenten und Befehl |

## Was schon läuft

Build, Typprüfung, Datenbank mit Migration, Kontoverwaltung per Kommandozeile, Service Worker mit Offline-Test, alle Stammdaten. Was noch fehlt, steht in `aufgaben/`.

Lizenzen der Daten: `LIZENZEN.md`.
