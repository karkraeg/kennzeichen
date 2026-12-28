CREATE TABLE konto (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (length(name) BETWEEN 2 AND 40),
  kennwort   TEXT NOT NULL,                    -- scrypt$N$r$p$salt$hash (base64url)
  heimat     TEXT NOT NULL DEFAULT '03404' CHECK (length(heimat) = 5), -- AGS, für "Alle Nachbarn"
  rev        INTEGER NOT NULL DEFAULT 0,       -- Synchronisationszähler, wächst mit jeder Änderung
  angelegt   INTEGER NOT NULL
) STRICT;

CREATE TABLE sitzung (
  token_hash TEXT PRIMARY KEY,                 -- sha256(token) hex, nie das Token selbst
  konto_id   INTEGER NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  angelegt   INTEGER NOT NULL,
  gesehen    INTEGER NOT NULL,
  ablauf     INTEGER NOT NULL,
  geraet     TEXT NOT NULL DEFAULT ''
) STRICT;
CREATE INDEX sitzung_konto ON sitzung(konto_id);
CREATE INDEX sitzung_ablauf ON sitzung(ablauf);

CREATE TABLE sichtung (
  konto_id   INTEGER NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  id         TEXT NOT NULL CHECK (length(id) = 36),        -- UUID vom Gerät
  code       TEXT NOT NULL CHECK (length(code) BETWEEN 1 AND 3),
  am         INTEGER NOT NULL,                 -- Zeitpunkt der Sichtung, ms UTC
  tag        TEXT NOT NULL CHECK (tag GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), -- lokaler Kalendertag
  ort        TEXT CHECK (ort IS NULL OR length(ort) = 5),  -- AGS des Kreises, in dem gesehen wurde; freiwillig
  geloescht  INTEGER NOT NULL DEFAULT 0 CHECK (geloescht IN (0, 1)),
  rev        INTEGER NOT NULL,
  PRIMARY KEY (konto_id, id)
) STRICT, WITHOUT ROWID;
CREATE INDEX sichtung_rev ON sichtung(konto_id, rev);

CREATE TABLE satz (
  konto_id   INTEGER NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  id         TEXT NOT NULL CHECK (length(id) = 36),
  code       TEXT NOT NULL CHECK (length(code) BETWEEN 1 AND 3),
  text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 200),
  am         INTEGER NOT NULL,
  geloescht  INTEGER NOT NULL DEFAULT 0 CHECK (geloescht IN (0, 1)),
  rev        INTEGER NOT NULL,
  PRIMARY KEY (konto_id, id)
) STRICT, WITHOUT ROWID;
CREATE INDEX satz_rev ON satz(konto_id, rev);
