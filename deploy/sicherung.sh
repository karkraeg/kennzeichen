#!/usr/bin/env bash
# Konsistente Kopie der Datenbank im laufenden Betrieb. Aufruf: deploy/sicherung.sh /pfad/zum/sicherungsordner
set -euo pipefail
ziel="${1:?Zielordner fehlt}"
hier="$(cd "$(dirname "$0")" && pwd)"
datei="kennzeichen-$(date +%F-%H%M).sqlite"
mkdir -p "$ziel"
dc() { docker compose -f "$hier/compose.yml" "$@"; }
dc exec -T app node -e "require('better-sqlite3')(process.env.DB_PFAD,{fileMustExist:true}).backup('/var/lib/kennzeichen/sicherung.tmp').then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})"
dc cp app:/var/lib/kennzeichen/sicherung.tmp "$ziel/$datei"
dc exec -T app rm /var/lib/kennzeichen/sicherung.tmp
# nur eigene Dateien, die ältesten jenseits von 30
find "$ziel" -maxdepth 1 -name 'kennzeichen-*.sqlite' -printf '%f\n' | sort -r | tail -n +31 | while read -r alt; do rm -- "$ziel/$alt"; done
echo "$ziel/$datei"
