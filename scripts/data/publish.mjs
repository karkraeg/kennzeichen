// Legt die gebauten Daten als versionierte statische Dateien ab. Der Service Worker nimmt sie in den Offline-Speicher auf.
import { cpSync, rmSync } from 'node:fs';
const ziel = new URL('../../static/daten/', import.meta.url);
rmSync(ziel, { recursive: true, force: true });
cpSync(new URL('../../data/dist/', import.meta.url), ziel, { recursive: true });
