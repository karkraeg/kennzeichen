# Kennzeichen-PWA

Deutsche Kfz-Kürzel auf Autofahrten sammeln: Karte, Punkte nach Seltenheit, Steckbriefe, Erfolge, Satzspiel, Ratespiel. Offline nutzbar, selbst gehostet.

## So sieht es aus

Beispieldaten.

| Karte | Eintragen | Treffer |
| --- | --- | --- |
| <img src="bilder/handy-karte.png" width="250" alt="Karte"> | <img src="bilder/handy-eintragen.png" width="250" alt="Eintragen"> | <img src="bilder/handy-treffer.png" width="250" alt="Treffer"> |

| Steckbrief | Sammlung | Erfolge |
| --- | --- | --- |
| <img src="bilder/handy-steckbrief.png" width="250" alt="Steckbrief"> | <img src="bilder/handy-sammlung.png" width="250" alt="Sammlung"> | <img src="bilder/handy-erfolge.png" width="250" alt="Erfolge"> |

### Dunkel

Folgt der Einstellung des Geräts.

| Karte | Sammlung | Steckbrief | Treffer |
| --- | --- | --- | --- |
| <img src="bilder/dunkel-karte.png" width="190" alt="Karte"> | <img src="bilder/dunkel-sammlung.png" width="190" alt="Sammlung"> | <img src="bilder/dunkel-steckbrief.png" width="190" alt="Steckbrief"> | <img src="bilder/dunkel-treffer.png" width="190" alt="Treffer"> |

### Tablet

| Sammlung | Karte, dunkel |
| --- | --- |
| <img src="bilder/tablet-sammlung.png" width="420" alt="Sammlung"> | <img src="bilder/tablet-karte.png" width="420" alt="Karte, dunkel"> |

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
