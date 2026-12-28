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
const kreiseVon = (c) => [...K.get(c).kreise].sort().join();
assert.equal(kreiseVon('OS'), '03404,03459');
assert.equal(kreiseVon('M'), '09162,09184');
assert.equal(kreiseVon('QLB'), '15085');
assert.equal(kreiseVon('BK'), '08119,08127,15083');
assert.equal(K.get('QLB').altkreis, 'Quedlinburg');
assert.deepEqual(['MO', 'QLB', 'GRI', 'LE', 'WI'].map((c) => K.get(c).punkte), [5, 7, 13, 15, 1]);
const summe = kuerzel.reduce((s, k) => s + k.bestand, 0);
assert.ok(Math.abs(summe / 61341244 - 1) < 0.02, `Bestand passt zum Bundeswert: ${summe}`);
for (const e of erfolge) for (const a of e.regel.ags ?? []) assert.ok(A.has(a), `${e.id}: ${a}`);
for (const [c, t] of Object.entries(texte)) assert.ok(K.has(c) && t.text && t.url && t.lizenz, `Ortstext ${c}`);
console.log(`Daten in Ordnung: ${kuerzel.length} Kürzel, ${kreise.length} Kreise, ${Object.keys(texte).length} Ortstexte`);
