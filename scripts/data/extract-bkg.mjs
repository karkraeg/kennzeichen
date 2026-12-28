// Einmalig ausgeführt; Ergebnis liegt in data/quellen/bkg-historisch/. Nur für neue Datenstände erneut nötig.
// Aufruf: node scripts/data/extract-bkg.mjs <Klon von github.com/MichaelKreil/verwaltungsgebiete>
// Benötigt: npm i --no-save topojson-server topojson-simplify topojson-client
import fs from 'node:fs';
import zlib from 'node:zlib';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { feature } from 'topojson-client';

const src = process.argv[2];
if (!src) throw new Error('Pfad zum Klon fehlt');
const out = new URL('../../data/quellen/bkg-historisch/', import.meta.url);
const load = (d, n) => JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(`${src}/data/${d}/${n}.geojson.br`)));

// Abbildung lon/lat -> Karten-viewBox (0 0 386 524) aus den Kreis-Zentroiden von kreisgrenzen rekonstruieren
const kreise = JSON.parse(fs.readFileSync(new URL('../../data/quellen/kreisgrenzen/kreise.json', import.meta.url)));
const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const fit = (xs, ys) => {
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  const a = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return [a, my - a * mx];
};
const [ax, bx] = fit(kreise.map((k) => k.lon), kreise.map((k) => k.x));
const [ay, by] = fit(kreise.map((k) => merc(k.lat)), kreise.map((k) => k.y));
const project = ([lon, lat]) => [ax * lon + bx, ay * merc(lat) + by];
const err = Math.max(...kreise.map((k) => { const [x, y] = project([k.lon, k.lat]); return Math.hypot(x - k.x, y - k.y); }));
if (err > 0.2) throw new Error(`Projektion passt nicht (${err})`);

const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const center = (g) => {
  const r = polys(g).map((p) => p[0]).sort((a, b) => area(b) - area(a))[0];
  let a = 0, x = 0, y = 0;
  r.forEach((p, i) => { const q = r[(i + 1) % r.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; y += (p[1] + q[1]) * c; });
  return [x / (3 * a), y / (3 * a)];
};
const rd = (n, d = 1) => +n.toFixed(d);

// 1) Gemeinden: aktueller Stand plus 1997 für inzwischen eingemeindete Orte
const gem = [];
for (const [stand, d] of [[2026, '2026-01-01'], [1997, '1997-12-31']]) {
  const best = new Map();
  for (const f of load(d, '5_gemeinden').features) {
    const p = f.properties, ags = p.AGS ?? p.KEY;
    if (!p.GEN || !ags || !f.geometry) continue;
    const size = Math.max(...polys(f.geometry).map((q) => area(q[0])));
    if (!best.has(ags) || best.get(ags).size < size) best.set(ags, { size, row: [p.GEN, ags, ...center(f.geometry).map((v) => rd(v, 4)), stand] });
  }
  gem.push(...[...best.values()].map((v) => v.row));
}
fs.writeFileSync(new URL('gemeinden.json', out), JSON.stringify({ felder: ['name', 'ags', 'lon', 'lat', 'stand'], zeilen: gem }));

// 2) Altkreise: Kreise von 1997 und 2006, deren Name heute nicht mehr vorkommt, als SVG-Pfade im Kartenmaßstab
const heute = new Set(kreise.map((k) => k.name));
const alt = {};
for (const d of ['2006-12-31', '1997-12-31']) {
  const fc = load(d, '3_kreise');
  fc.features = fc.features.filter((f) => f.properties.GEN && f.geometry && (f.properties.GF ?? 4) === 4 && !heute.has(f.properties.GEN) && !alt[f.properties.GEN]);
  const conv = (c) => (typeof c[0] === 'number' ? project(c) : c.map(conv));
  for (const f of fc.features) f.geometry.coordinates = conv(f.geometry.coordinates);
  const topo = simplify(presimplify(topology({ k: fc }, 1e6)), 0.25);
  for (const f of feature(topo, topo.objects.k).features) {
    const rings = polys(f.geometry).flat().filter((r) => area(r) > 0.3);
    if (!rings.length) continue;
    const path = rings.map((r) => 'M' + r.slice(0, -1).map((p) => `${rd(p[0])} ${rd(p[1])}`).join('L') + 'Z').join('');
    const [x, y] = center(f.geometry);
    const name = f.properties.GEN;
    if (alt[name] && alt[name].stand === d.slice(0, 4)) alt[name].path += path;
    else alt[name] = { stand: d.slice(0, 4), x: rd(x), y: rd(y), path };
  }
}
fs.writeFileSync(new URL('altkreise.json', out), JSON.stringify(alt));
console.log(gem.length, 'Gemeinden,', Object.keys(alt).length, 'Altkreise, max. Projektionsfehler', err.toFixed(3));
