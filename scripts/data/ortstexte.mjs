// Lädt zu jedem Kürzel eine Kurzfassung aus der deutschen Wikipedia (docs/03-daten.md, Ortstexte).
// Aufruf: node scripts/data/ortstexte.mjs
// Jede Antwort liegt im Zwischenspeicher, ein zweiter Lauf lädt nichts neu. Höchstens eine Anfrage je Sekunde.
// Umgebungsvariable KONTAKT: Kontaktangabe für den User-Agent. Fehlt sie, geht nur der Programmname mit.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const root = new URL('../../data/', import.meta.url);
const ablage = new URL('quellen/ortstexte/', root);
const speicher = new URL('cache/', ablage);
fs.mkdirSync(speicher, { recursive: true });
const json = (u) => JSON.parse(fs.readFileSync(u, 'utf8'));
const AGENT = 'kennzeichen-pwa/0.1' + (process.env.KONTAKT ? ` (${process.env.KONTAKT})` : '');
const HOECHSTENS = 320;
/** Beim Lesen gefunden: Im Artikel ist der zweite Satz verstümmelt, es bleibt beim ersten. */
const NUR_ERSTER_SATZ = new Set(['AU']);
/** ortstitel.csv: code,titel. Titel enthalten keine Kommas. */
const parseCsv = (text) => text.trim().split(/\r?\n/).slice(1).map((z) => [z.slice(0, z.indexOf(',')), z.slice(z.indexOf(',') + 1)]);

// --- Laden mit Zwischenspeicher und Anfragegrenze ---
let zuletzt = 0, geladen = 0;
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
async function anfrage(url, optionen = {}) {
  for (let versuch = 1; ; versuch++) {
    await warte(Math.max(0, zuletzt + 1100 - Date.now()));
    zuletzt = Date.now(); geladen++;
    const r = await fetch(url, { ...optionen, redirect: 'manual', headers: { 'User-Agent': AGENT, ...optionen.headers } });
    if (r.status >= 300 && r.status < 400) { url = new URL(r.headers.get('location'), url).href; versuch--; continue; }
    if ((r.status === 429 || r.status >= 500) && versuch < 5) { await warte((+r.headers.get('retry-after') || 10 * versuch) * 1000); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }
}
async function gemerkt(schluessel, holen) {
  const datei = new URL(createHash('sha256').update(schluessel).digest('hex').slice(0, 20) + '.json', speicher);
  if (fs.existsSync(datei)) return json(datei);
  const eintrag = { schluessel, abgerufen: new Date().toISOString().slice(0, 10), antwort: await holen() };
  fs.writeFileSync(datei, JSON.stringify(eintrag));
  return eintrag;
}

/** Wikidata: Schlüssel -> Titel der deutschen Artikel. eigenschaft P440 (Kreis) oder P439 (Gemeinde). */
async function artikel(eigenschaft, schluessel) {
  const abfrage = `SELECT ?schluessel ?artikel ?ende WHERE {
  VALUES ?schluessel { ${schluessel.map((s) => `"${s}"`).join(' ')} }
  ?item wdt:${eigenschaft} ?schluessel .
  ?artikel schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> .
  OPTIONAL { ?item wdt:P576 ?ende }
}`;
  const { antwort } = await gemerkt(abfrage, () => anfrage('https://query.wikidata.org/sparql', {
    method: 'POST', body: new URLSearchParams({ query: abfrage }), headers: { Accept: 'application/sparql-results+json' } }));
  const treffer = new Map();
  for (const z of antwort.results.bindings) {
    const titel = decodeURIComponent(z.artikel.value.split('/wiki/')[1]).replaceAll('_', ' ');
    const liste = treffer.get(z.schluessel.value) ?? [];
    liste.push({ titel, aufgeloest: Boolean(z.ende) });
    treffer.set(z.schluessel.value, liste);
  }
  return treffer;
}

/** Bei mehreren Artikeln zum selben Schlüssel: bestehende vor aufgelösten, dann der zum Namen passende. */
function waehlen(liste, name) {
  const n = name.toLowerCase();
  const rang = ({ titel, aufgeloest }) => {
    const t = titel.toLowerCase();
    const passt = t === n || t === `landkreis ${n}` || t === `${n}kreis` ? 0 : t.startsWith(n) || t.includes(n) ? 1 : 2;
    return (aufgeloest ? 10 : 0) + passt;
  };
  return [...liste].sort((a, b) => rang(a) - rang(b) || a.titel.length - b.titel.length)[0]?.titel;
}

// --- Text säubern und auf ganze Sätze kürzen ---
const LAUT = /[ˈˌːʃʒɐəɪʊɔɛœøŋʁçɡʏ̯͡]|IPA|Aussprache|anhören|ⓘ|°|Koordinaten|^\s*[\[,;:]|^\s*$/;
const NAMENSFORM = /^\s*(\[|(amtlich )?(nieder|ober)?sorbisch|(nieder|platt)deutsch|plattdüütsch|westfälisch|(ost)?fränkisch|bairisch|bayerisch|schwäbisch|alemannisch|hessisch|im örtlichen Dialekt|mundartlich)/i;

/** Entfernt Klammern (auch verschachtelte), deren Inhalt die Prüfung trifft. */
function klammern(text, weg) {
  const offen = []; let aus = '';
  for (const z of text) {
    if (z === '(' || z === '[') offen.push(aus.length);
    aus += z;
    if ((z === ')' || z === ']') && offen.length) {
      const ab = offen.pop();
      if (weg(aus.slice(ab + 1, -1))) aus = aus.slice(0, ab);
    }
  }
  return aus;
}
const glaetten = (t) => t.replace(/[­​]/g, '').replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/,([,.])/g, '$1').trim();

const KUERZEL = new Set(['St', 'Dr', 'ca', 'Chr', 'Nr', 'bzw', 'ggf', 'etc', 'vgl', 'sog', 'inkl', 'evtl', 'Prof', 'Skt', 'Jh', 'Jhd', 'Oldb', 'Opf', 'OPf', 'UFr', 'Erzgeb', 'Vogtl', 'Westf', 'Holst', 'Württ', 'Bay', 'Sa', 'Mio', 'Mrd', 'Einw', 'geb', 'gest', 'Hl', 'hl', 'bayr', 'bair', 'frz', 'lat', 'amtl', 'Kr', 'Rhld', 'Pf', 'Ndb', 'Obb', 'Mfr', 'Ofr', 'Ufr']);
const SATZANFANG = /^(Die|Der|Das|Sie|Er|Es|Im|In|Seit|Am|An|Mit|Zum|Zur|Zu|Bis|Von|Vom|Heute|Dort|Hier|Als|Nach|Bei|Ihr|Ihre|Sein|Seine|Durch|Neben|Sitz)$/;
function saetze(text) {
  const aus = []; let start = 0, tiefe = 0;
  for (let i = 0; i < text.length; i++) {
    const z = text[i];
    if (z === '(') tiefe++;
    else if (z === ')') tiefe = Math.max(0, tiefe - 1);
    if (tiefe || !'.!?'.includes(z)) continue;
    let ende = i + 1;
    while ('"“”«»'.includes(text[ende] ?? '-')) ende++;
    const rest = text.slice(ende);
    if (rest && !/^ [A-ZÄÖÜ0-9„"»]/.test(rest)) continue;
    if (z === '.' && rest) {
      const wort = text.slice(start, i).split(/[ (\/–-]/).at(-1);
      const naechstes = rest.trim().split(/[ ,]/)[0];
      if (KUERZEL.has(wort) || wort.includes('.') || /^\p{L}$/u.test(wort)) continue;
      if (/^\d{1,2}$/.test(wort) && !SATZANFANG.test(naechstes)) continue;
    }
    aus.push(text.slice(start, ende).trim());
    start = ende;
  }
  return aus; // ein Rest ohne Satzzeichen ist abgeschnitten und entfällt
}

function kuerzen(roh, anzahl = 3) {
  const ohneLautschrift = roh.replace(/,? (regional |örtlich |mundartlich )?(auch )?\[[^\]]*\],?/g, '');
  const sauber = glaetten(klammern(ohneLautschrift, (i) => LAUT.test(i) || NAMENSFORM.test(i)));
  // Passt schon der erste Satz nicht, fallen alle Klammern weg.
  for (const fassung of [sauber, glaetten(klammern(sauber, () => true))]) {
    let text = '';
    for (const s of saetze(fassung).slice(0, anzahl)) {
      const laenger = text ? `${text} ${s}` : s;
      if (laenger.length > HOECHSTENS) break;
      text = laenger;
    }
    if (text) return text;
  }
  return '';
}

// --- Ablauf ---
const kuerzel = json(new URL('dist/kuerzel.json', root));
const manuell = new Map(parseCsv(fs.readFileSync(new URL('quellen/manuell/ortstitel.csv', root), 'utf8')));
const perKreis = (k) => k.haupt || !k.gemeinde;

const probe = [await artikel('P440', ['15085']), await artikel('P439', ['15085235'])];
if (!probe[0].get('15085')?.some((a) => a.titel === 'Landkreis Harz') || !probe[1].get('15085235')?.some((a) => a.titel === 'Quedlinburg'))
  throw new Error('Wikidata-Eigenschaften P440/P439 liefern nicht Landkreis Harz und Quedlinburg');

// Abgefragt werden alle Schlüssel, damit Änderungen an ortstitel.csv die Abfrage nicht neu auslösen.
const kreis = await artikel('P440', [...new Set(kuerzel.filter(perKreis).map((k) => k.kreise[0]))].sort());
const gemeinde = await artikel('P439', [...new Set(kuerzel.filter((k) => !perKreis(k)).map((k) => k.gemeinde))].sort());

const texte = {}, luecken = [];
for (const k of kuerzel) {
  const titel = manuell.get(k.code) ?? waehlen((perKreis(k) ? kreis.get(k.kreise[0]) : gemeinde.get(k.gemeinde)) ?? [], k.name);
  const luecke = (grund) => luecken.push(`${k.code} (${k.name}): ${grund}`);
  if (!titel) { luecke('kein Artikel über Wikidata'); continue; }
  if (!k.haupt && !k.gemeinde && !manuell.has(k.code)) { luecke('Altkennzeichen ohne Eintrag in ortstitel.csv'); continue; }
  const adresse = 'https://de.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(titel.replaceAll(' ', '_'));
  const { antwort: a, abgerufen } = await gemerkt(adresse, async () => {
    const s = await anfrage(adresse);
    return s && { type: s.type, title: s.title, extract: s.extract, url: s.content_urls.desktop.page };
  });
  if (!a) { luecke(`Artikel "${titel}" fehlt`); continue; }
  if (a.type !== 'standard') { luecke(`"${titel}" ist keine normale Seite (${a.type})`); continue; }
  const text = kuerzen(a.extract, NUR_ERSTER_SATZ.has(k.code) ? 1 : 3);
  if (!text) { luecke(`erster Satz von "${a.title}" ist länger als ${HOECHSTENS} Zeichen`); continue; }
  texte[k.code] = { text, url: a.url, titel: a.title, lizenz: 'CC BY-SA 4.0', abgerufen };
}
fs.writeFileSync(new URL('ortstexte.json', ablage), JSON.stringify(texte, null, 1) + '\n');
fs.writeFileSync(new URL('dist/ortstexte.json', root), JSON.stringify(texte));
console.log(`${Object.keys(texte).length} von ${kuerzel.length} Kürzeln mit Text, ${geladen} Anfragen`);
if (luecken.length) console.log('Ohne Text:\n' + luecken.join('\n'));
