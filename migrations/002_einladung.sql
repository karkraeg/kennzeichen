-- Einmalige Einladungen zum Mitsammeln (ADR 006). Nur der SHA-256 des Tokens.
CREATE TABLE einladung (
  token_hash TEXT PRIMARY KEY,
  konto_id   INTEGER NOT NULL REFERENCES konto(id) ON DELETE CASCADE,
  ablauf     INTEGER NOT NULL
) STRICT;
