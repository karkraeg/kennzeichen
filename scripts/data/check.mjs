// Prüft data/dist/ gegen bekannte Tatsachen. Läuft in CI und nach jeder Datenänderung.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const J = (n) => JSON.parse(fs.readFileSync(new URL(`../../data/dist/${n}.json`, import.meta.url), 'utf8'));
const [kuerzel, kreise, karte, erfolge, texte] = ['kuerzel', 'kreise', 'karte', 'erfolge', 'ortstexte'].map(J);
const K = new Map(kuerzel.map((k) => [k.code, k])), A = new Map(kreise.map((k) => [k.ags, k]));

assert.equal(K.size, kuerzel.length, 'Kürzel sind eindeutig');
assert.ok(kuerzel.length >= 700 && kuerzel.length <= 760, `Anzahl Kürzel plausibel: ${kuerzel.length}`);
assert.equal(kreise.length, 401);
assert.equal(new Set(kreise.map((k) => k.bl)).size, 16);
for (const k of kuerzel) {
  assert.match(k.code, /^[A-ZÄÖÜ]{1,3}$/, k.code);
  assert.ok(k.kreise.length && k.kreise.every((a) => A.has(a)), `${k.code}: Kreise`);
  assert.ok(k.punkte >= 1 && k.punkte <= 20 && Number.isInteger(k.punkte), `${k.code}: Punkte`);
  assert.ok(k.punkt.x > 0 && k.punkt.x < karte.breite && k.punkt.y > 0 && k.punkt.y < karte.hoehe, `${k.code}: Lage`);
  assert.ok(!k.altkreis || karte.altkreise[k.altkreis], `${k.code}: Altkreis`);
  assert.ok(k.name && k.bestand >= 0, k.code);
}
for (const k of kreise) {
  assert.ok(k.kuerzel.length, `${k.label}: hat Kürzel`);
  assert.ok(karte.kreise[k.ags], `${k.label}: hat Umriss`);
  for (const n of k.nachbarn) assert.ok(A.get(n).nachbarn.includes(k.ags), `${k.label}: Nachbarn symmetrisch`);
}
// Ortung: bekannte Orte liegen im richtigen Kreis
const ortung = J('ortung');
assert.equal(Object.keys(ortung).length, 401);
const drin = (r, x, y) => { let d = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > y !== r[j + 1] > y && x < ((r[j] - r[i]) * (y - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) d = !d; return d; };
const orte = JSON.parse(fs.readFileSync(new URL('../../docs/testvektoren/ortung.json', import.meta.url), 'utf8'));
for (const o of orte.filter((o) => !o.nurMitToleranz)) {
  const t = Object.entries(ortung).filter(([, ps]) => ps.some((p) => drin(p[0], o.lon * 1e4, o.lat * 1e4) && !p.slice(1).some((l) => drin(l, o.lon * 1e4, o.lat * 1e4)))).map(([a]) => a);
  assert.deepEqual(t, o.ags ? [o.ags] : [], o.name);
}
const kreiseVon = (c) => [...K.get(c).kreise].sort().join();
assert.equal(kreiseVon('OS'), '03404,03459');
assert.equal(kreiseVon('M'), '09162,09184');
assert.equal(kreiseVon('QLB'), '15085');
assert.equal(kreiseVon('BK'), '08119,08127,15083');
assert.equal(K.get('QLB').altkreis, 'Quedlinburg');
assert.deepEqual(['MO', 'QLB', 'GRI', 'LE', 'WI'].map((c) => K.get(c).punkte), [7, 10, 17, 19, 1]);
const summe = kuerzel.reduce((s, k) => s + k.bestand, 0);
assert.ok(Math.abs(summe / 61341244 - 1) < 0.02, `Bestand passt zum Bundeswert: ${summe}`);
for (const e of erfolge) for (const a of e.regel.ags ?? []) assert.ok(A.has(a), `${e.id}: ${a}`);
for (const [c, t] of Object.entries(texte)) assert.ok(K.has(c) && t.text && t.url && t.lizenz, `Ortstext ${c}`);
console.log(`Daten in Ordnung: ${kuerzel.length} Kürzel, ${kreise.length} Kreise, ${Object.keys(texte).length} Ortstexte`);
