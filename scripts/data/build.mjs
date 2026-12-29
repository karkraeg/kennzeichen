// Baut data/dist/ aus data/quellen/. Ohne Abhängigkeiten, deterministisch. Aufruf: node scripts/data/build.mjs [--bericht]
import fs from 'node:fs';
const root = new URL('../../data/', import.meta.url);
const read = (p) => fs.readFileSync(new URL('quellen/' + p, root), 'utf8').replace(/^\uFEFF/, '');
const json = (p) => JSON.parse(read(p));

export function parseCsv(text) {
  const rows = [[]]; let cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { rows.at(-1).push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  if (cell || rows.at(-1).length) rows.at(-1).push(cell);
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const norm = (s) => s.toLowerCase().replace(/ß/g, 'ss').replace(/\([^)]*\)/g, '')
  .replace(/raststatt/g, 'rastatt').replace(/kehlheim/g, 'kelheim').replace(/winsheim/g, 'windsheim').replace(/frankfurt\/main/g, 'frankfurt am main').replace(/neunkirchen saar/g, 'neunkirchen')
  .replace(/alb-donaukreis/g, 'alb-donau-kreis').replace(/\bi\. ?d\. ?/g, 'in der ').replace(/\ba\. ?d\. ?/g, 'an der ').replace(/\bi\. ?/g, 'im ').replace(/\ba\. ?/g, 'am ')
  .replace(/\bopf\.?/g, 'oberpfalz').replace(/wunsiedel im fichtelgebirge/g, 'wunsiedel').replace(/^(freie und |freie )?hansestadt /, '').replace(/^landkreis | landkreis$/g, '')
  .replace(/[^a-zäöü]/g, '').replace(/westerwaldkreis/, 'westerwald');

const kreise = json('kreisgrenzen/kreise.json');
const kreisById = new Map(kreise.map((k) => [k.id, k]));
const isStadt = (k) => /stadt/i.test(k.bez);
const byName = new Map();
for (const k of kreise) { const n = norm(k.name); byName.set(n, [...(byName.get(n) ?? []), k]); }
const manuell = new Map(parseCsv(read('manuell/zuordnung.csv')).map((r) => [r.stadtOderKreis, r.ags]));
const probleme = [];

/** Text der KBA-Liste -> amtliche Kreisschlüssel */
function zuordnen(text, fussnoten, land) {
  if (manuell.has(text)) return manuell.get(text).split(';').map((a) => (a.startsWith('NAME:') ? byName.get(norm(a.slice(5)))?.[0]?.id : a));
  const t = text.replace(/ außer .*$/, '').replace(/ in (Donauwörth|Wetzlar, Kreis|Friedberg Hessen)$/, '').replace(/^(Saarbrücken), Stadt und Stadtverband$/, 'Regionalverband Saarbrücken')
    .replace(/^Trier, Stadt und /, 'Trier, Stadt, ').replace(/^Nürnberg Stadt/, 'Nürnberg, Stadt').replace(/, Gemeinde Büsingen.*$/, '');
  const teile = []; // "X, Stadt, Y" -> [X (Stadt), Y]
  for (const p of t.split(', ')) {
    if (p === 'Stadt') teile.at(-1).art = 'stadt';
    else if (p === 'Landkreis') teile.at(-1).art = 'land';
    else teile.push({ name: p, art: /^Landkreis /.test(p) ? 'land' : '' });
  }
  const beide = /^[12](,[12])?$/.test(fussnoten) && teile.length === 1;
  const ids = [];
  for (const { name, art } of teile) {
    let c = byName.get(norm(name)) ?? [];
    const imLand = c.filter((k) => k.land === land);
    if (imLand.length) c = imLand;
    if (!c.length) { probleme.push(`Kreis nicht gefunden: ${text} -> ${name}`); continue; }
    if (beide) ids.push(...c.map((k) => k.id));
    else {
      const wahl = art === 'stadt' ? c.filter(isStadt) : c.filter((k) => !isStadt(k));
      ids.push(...(wahl.length ? wahl : c).map((k) => k.id));
    }
  }
  return [...new Set(ids)];
}

// Land des ersten Kreises. Die Quelle ordnet BK (Börde, Backnang) Baden-Württemberg zu, Hauptkreis ist aber Börde.
const LAND = Object.fromEntries(['SH', 'HH', 'NI', 'HB', 'NW', 'HE', 'RP', 'BW', 'BY', 'SL', 'BE', 'BB', 'MV', 'SN', 'ST', 'TH'].map((c, i) => [String(i + 1).padStart(2, '0'), c]));
const zeilen = parseCsv(read('openpotato/kennzeichen.csv'));
// Eintrag 'BK:15083' = Hauptkürzel nur in diesem Kreis, in den übrigen zählt es als Altkennzeichen
const hauptNur = new Map(read('manuell/hauptkuerzel.txt').split(/\s+/).filter(Boolean).map((e) => e.split(':')).map(([c, a]) => [c, a ? [a] : null]));
const haupt = new Set(hauptNur.keys());
const istHauptIn = (code, ags) => haupt.has(code) && (!hauptNur.get(code) || hauptNur.get(code).includes(ags));
const flotten = new Set(parseCsv(read('manuell/flotten.csv')).map((r) => r.code));
const bestandFix = new Map(parseCsv(read('manuell/bestand.csv')).map((r) => [r.code, { n: +r.fahrzeuge, art: r.art }]));
const einwohner = new Map(parseCsv(read('manuell/einwohner.csv')).map((r) => [r.ags, +r.einwohner]));
const orte = new Map(parseCsv(read('manuell/orte.csv')).map((r) => [r.code, r]));
const altkreise = json('bkg-historisch/altkreise.json');
const altNorm = new Map(Object.keys(altkreise).map((n) => [norm(n), n]));
const gem = json('bkg-historisch/gemeinden.json').zeilen.map(([name, ags, lon, lat, stand]) => ({ name, n: norm(name.replace(/, .*$/, '').replace(/[\/].*$/, '')), ags, lon, lat, stand }));
const dist = (a, b) => Math.hypot((a.lon - b.lon) * 0.63, a.lat - b.lat) * 111;
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const [k0, k1] = [kreisById.get('01054'), kreisById.get('09172')];
const kx = (k1.x - k0.x) / (k1.lon - k0.lon), ky = (k1.y - k0.y) / (merc(k1.lat) - merc(k0.lat));
const karte = (p) => ({ x: +(k0.x + (p.lon - k0.lon) * kx).toFixed(1), y: +(k0.y + (merc(p.lat) - merc(k0.lat)) * ky).toFixed(1) });

const kuerzel = zeilen.map((r) => {
  const code = r['Unterscheidungszeichen'], land = r['Bundesland.Name'];
  const ags = zuordnen(r.StadtOderKreis, r['Fußnoten'], land);
  // Ist das Kürzel nur in einem seiner Kreise Hauptkürzel, gibt dieser Name, Lage und Ortstext (ZW: Zweibrücken)
  const nur = hauptNur.get(code)?.[0];
  if (ags.includes(nur)) ags.sort((a, b) => Number(b === nur) - Number(a === nur));
  const bezug = kreisById.get(ags[0]);
  const istHaupt = haupt.has(code);
  let ort = null, punkt = null, altkreis = null, gemeinde = null;
  if (!istHaupt && bezug) {
    const o = orte.get(code), token = norm(o?.ort || r.Herleitung);
    // Kandidaten: exakter Name vor "Bad X" vor Namensanfang, aktueller Stand vor 1997, höchstens 60 km vom Kreis entfernt
    const kand = gem.map((g) => ({ g, s: g.n === token ? 0 : g.n === 'bad' + token ? 1 : g.n.startsWith(token) || g.n.startsWith('bad' + token) ? 2 : 9 }))
      .filter((c) => c.s < 9 && Math.min(...ags.map((a) => dist(c.g, kreisById.get(a)))) < 60)
      .sort((a, b) => a.s - b.s || b.g.stand - a.g.stand || Number(ags.includes(b.g.ags.slice(0, 5))) - Number(ags.includes(a.g.ags.slice(0, 5))) || dist(a.g, bezug) - dist(b.g, bezug));
    if (o?.lon) { ort = o.ort; punkt = karte({ lon: +o.lon, lat: +o.lat }); }
    else if (kand.length) { if (kand[0].g.stand === 2026) gemeinde = kand[0].g.ags; ort = o?.ort || kand[0].g.name.replace(/, .*$/, ''); punkt = karte(kand[0].g); }
    altkreis = altNorm.get(token) ?? (o?.altkreis || null);
    if (altkreis && !altkreise[altkreis]) { probleme.push(`Altkreis fehlt: ${code} ${altkreis}`); altkreis = null; }
    if (!ort && altkreis) { ort = altkreis; punkt = { x: altkreise[altkreis].x, y: altkreise[altkreis].y }; }
    if (!ort) { probleme.push(`Ort ungeklärt: ${code} ${r.Herleitung} (${r.StadtOderKreis})`); ort = o?.ort || r.Herleitung; }
  }
  return { code, name: ort ?? bezug?.name ?? r.StadtOderKreis, herleitung: r.Herleitung, land: bezug.land, bl: LAND[bezug.bl], kreise: ags, haupt: istHaupt, gemeinde, altkreis, punkt: punkt ?? (bezug ? { x: bezug.x, y: bezug.y } : null), flotte: flotten.has(code) };
});

// --- Fahrzeugbestand schätzen (docs/03-daten.md, Abschnitt Häufigkeit) ---
const KFZ_JE_EW = 0.735, SUMME_ALT = 7463971;
const altJeKreis = new Map();
for (const k of kuerzel) for (const a of k.kreise) if (!istHauptIn(k.code, a)) altJeKreis.set(a, (altJeKreis.get(a) ?? 0) + 1);
const altAnteil = (a, c) => { const n = altJeKreis.get(a) ?? 0; return (c * n) / (1 + c * n); };
const kreisBestand = (a) => (einwohner.get(a) ?? 0) * KFZ_JE_EW;
let lo = 0, hi = 2;
for (let i = 0; i < 60; i++) { const c = (lo + hi) / 2, s = kreise.reduce((x, k) => x + kreisBestand(k.id) * altAnteil(k.id, c), 0); if (s < SUMME_ALT) lo = c; else hi = c; }
const c = (lo + hi) / 2;
const hauptJeKreis = new Map();
for (const k of kuerzel) for (const a of k.kreise) if (istHauptIn(k.code, a)) hauptJeKreis.set(a, (hauptJeKreis.get(a) ?? 0) + 1);
// Punkte logarithmisch über die ganze Spanne: das häufigste Kennzeichen bringt 1, das seltenste 20.
const bestaende = [];
const punkteFuer = (n, flotte) => {
  if (flotte) return 1;
  const [min, max] = [Math.min(...bestaende), Math.max(...bestaende)];
  return 1 + Math.round((19 * Math.log10(max / n)) / Math.log10(max / min));
};
for (const k of kuerzel) {
  const fix = bestandFix.get(k.code);
  const n = fix ? fix.n : k.kreise.reduce((s, a) => s + kreisBestand(a) * (istHauptIn(k.code, a) ? (1 - altAnteil(a, c)) / hauptJeKreis.get(a) : altAnteil(a, c) / altJeKreis.get(a)), 0);
  k.bestand = fix ? n : Math.round(n / 100) * 100;
  k.bestandArt = fix ? fix.art : 'geschaetzt';
}
bestaende.push(...kuerzel.filter((k) => !k.flotte).map((k) => k.bestand));
for (const k of kuerzel) k.punkte = punkteFuer(k.bestand, k.flotte);
kuerzel.sort((a, b) => a.code.localeCompare(b.code, 'de'));

const hatKuerzel = new Map(kreise.map((k) => [k.id, []]));
for (const k of kuerzel) for (const a of k.kreise) hatKuerzel.get(a)?.push(k.code);
for (const k of kreise) if (!hatKuerzel.get(k.id).length) probleme.push(`Kreis ohne Kürzel: ${k.id} ${k.label}`);
for (const k of kreise) if (!hatKuerzel.get(k.id).some((x) => istHauptIn(x, k.id))) probleme.push(`Kreis ohne Hauptkürzel: ${k.id} ${k.label}: ${hatKuerzel.get(k.id)}`);
for (const h of haupt) if (!kuerzel.some((k) => k.code === h)) probleme.push(`Hauptkürzel unbekannt: ${h}`);

const quelle = json('kreisgrenzen/meta.json');
const karteQ = json('kreisgrenzen/kreis-karte.json'), de = json('kreisgrenzen/deutschland.json');
const benutzt = new Set(kuerzel.map((k) => k.altkreis).filter(Boolean));
const dist_ = new URL('dist/', root); fs.mkdirSync(dist_, { recursive: true });
const write = (n, d) => fs.writeFileSync(new URL(n, dist_), JSON.stringify(d));
write('kuerzel.json', kuerzel);
write('kreise.json', kreise.map((k) => ({ ags: k.id, name: k.name, label: k.label, bez: k.bez, bl: k.bl, land: k.land, flaecheKm2: k.areaKm2, x: k.x, y: k.y, nachbarn: k.neighbours, grenze: k.foreign, kueste: k.coast, einwohner: einwohner.get(k.id) ?? null, kuerzel: hatKuerzel.get(k.id) })));
write('karte.json', { breite: karteQ.width, hoehe: karteQ.height, kreise: karteQ.kreise, laender: de.laender, altkreise: Object.fromEntries([...benutzt].sort().map((n) => [n, altkreise[n].path])) });
// Umrisse in Grad für die Ortung auf dem Gerät: ags -> Polygone -> Ringe -> [lon, lat, lon, lat, …] in 1/10000 Grad
const geo = json('kreisgrenzen/kreise.geojson');
write('ortung.json', Object.fromEntries(geo.features.map((f) => [f.properties.id, (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)
  .map((poly) => poly.map((ring) => ring.flatMap(([lon, lat]) => [Math.round(lon * 1e4), Math.round(lat * 1e4)])))])));
write('auslaufend.json', parseCsv(read('openpotato/kennzeichen.auslaufend.csv')).filter((r) => !kuerzel.some((k) => k.code === r.Unterscheidungszeichen)).map((r) => ({ code: r.Unterscheidungszeichen, ehemals: r.BisherigerVerwaltungsbezirkOderKreis, abwicklung: r.Abwicklung })));
write('sonder.json', parseCsv(read('openpotato/sonderkennzeichen.csv')).map((r) => ({ code: r.Unterscheidungszeichen, typ: r.Typ, bedeutung: r.Bedeutung })));
write('erfolge.json', json('manuell/erfolge.json'));
if (fs.existsSync(new URL('quellen/ortstexte/ortstexte.json', root))) write('ortstexte.json', json('ortstexte/ortstexte.json'));
else write('ortstexte.json', {});
write('meta.json', { version: JSON.parse(read('manuell/version.json')).version, kuerzel: kuerzel.length, kreise: kreise.length, quellen: [
  { was: 'Kennzeichenliste', text: 'openpotato/kfz-kennzeichen, ODbL 1.0, nach KBA', url: 'https://github.com/openpotato/kfz-kennzeichen' },
  { was: 'Einwohnerzahlen', text: 'jgehrcke/covid-19-germany-gae, MIT, verändert', url: 'https://github.com/jgehrcke/covid-19-germany-gae' },
  { was: 'Kreisgrenzen', text: `${quelle.attribution}, dl-de/by-2-0, verändert`, url: quelle.sourceUrl },
  { was: 'Historische Kreise', text: '© GeoBasis-DE / BKG, dl-de/by-2-0, verändert', url: 'https://github.com/MichaelKreil/verwaltungsgebiete' } ] });
if (process.argv.includes('--bericht')) {
  console.log(kuerzel.length, 'Kürzel,', kuerzel.filter((k) => k.haupt).length, 'Haupt,', benutzt.size, 'Altkreise, c =', c.toFixed(3));
  const h = {}; for (const k of kuerzel) h[k.punkte] = (h[k.punkte] ?? 0) + 1; console.log('Punkte', h);
}
if (probleme.length) { console.error(probleme.join('\n')); process.exitCode = 1; }
