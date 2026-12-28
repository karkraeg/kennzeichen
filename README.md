# Kennzeichen-PWA

Deutsche Kfz-Kürzel auf Autofahrten sammeln: Karte, Punkte nach Seltenheit, Steckbriefe, Erfolge, Satzspiel. Offline nutzbar, selbst gehostet.

## Entwickeln

Node ab 22.17.

```sh
npm ci
npm run build && npm run check && npm test
npm run test:e2e        # vorher: npx playwright install chromium
```

## Betreiben

Mit Docker Compose hinter einem Reverse Proxy, der HTTPS übernimmt (Beispiel: `deploy/Caddyfile.beispiel`).

```sh
cp deploy/.env.example deploy/.env      # Domain eintragen
docker compose -f deploy/compose.yml up -d --build
docker compose -f deploy/compose.yml exec app node scripts/konto.mjs anlegen <Name>
```

Sicherung der Datenbank: `deploy/sicherung.sh <Zielordner>`.

## Inhalt

| Ordner | Inhalt |
| --- | --- |
| `src/`, `migrations/` | App und Server |
| `data/` | Quellen und gebaute Stammdaten |
| `tests/` | Unit- und Browsertests |
| `deploy/` | Dockerfile, Compose, Sicherung |

Lizenzen der Daten und Schriften: `LIZENZEN.md`.
