import { describe, expect, test } from 'vitest';
import { satzPruefen, schildAusSatz, schildLesen, VERBOTEN, zufallsschild } from '../../../src/lib/domain/satz.ts';
import { kuerzel, vektoren, zufallsfolge } from './daten.ts';

type Vektor = { schild: string; woerter: string[]; gueltig: boolean; fehltBei?: number };

describe('Testvektoren', () => {
  for (const v of vektoren<Vektor[]>('satz')) {
    test(`${v.schild}: ${v.woerter.join('|')}`, () => {
      expect(satzPruefen(v.schild, v.woerter)).toStrictEqual(v.gueltig ? { gueltig: true } : { gueltig: false, fehltBei: v.fehltBei });
    });
  }
});

test('zu wenige oder zu viele Wörter', () => {
  expect(satzPruefen('OS KA', ['Oma', 'sucht'])).toStrictEqual({ gueltig: false, fehltBei: 2 });
  expect(satzPruefen('F X', ['Frau', 'Xaver', 'Zwei'])).toStrictEqual({ gueltig: false, fehltBei: 2 });
});

test('eingetipptes Schild lesen, Ziffern werden verworfen', () => {
  for (const t of ['OS KA 123', 'os-ka', ' Os  Ka ', 'OS KA 123E', 'OS-KA 12 H', 'OS KA1']) expect(schildLesen(t), t).toBe('OS KA');
  expect(schildLesen('gö e 5')).toBe('GÖ E');
  for (const t of ['', 'OS', 'OSKA', '123', 'OSNA K', 'OS KAB', 'OS K A']) expect(schildLesen(t), t).toBeNull();
});

test('Schild aus Kürzel und Satz', () => {
  expect(schildAusSatz('OS', 'Oma sucht keine Ananas')).toBe('OS KA');
  expect(schildAusSatz('QLB', ' Quallen  lieben bunte taschen ')).toBe('QLB T');
  expect(schildAusSatz('F', 'Frau Äpfel')).toBe('F Ä');
});

test('100.000 Zufallsschilder sind gültig und nie verboten', () => {
  const zufall = zufallsfolge(3);
  const codes = new Set(kuerzel.map((k) => k.code));
  // kurze Kürzel häufig wählen, damit die Grenzfälle auch vorkommen
  const gesammelt = ['S', 'N', 'K', 'H', 'A'];
  let zwei = 0, ausGesammelt = 0;
  for (let i = 0; i < 100_000; i++) {
    const schild = zufallsschild(kuerzel, i % 2 ? gesammelt : [], zufall);
    const [code, rest, ...mehr] = schild.split(' ');
    if (mehr.length || !codes.has(code!) || !/^[A-Z]{1,2}$/.test(rest!)) expect.fail(schild);
    if (VERBOTEN.includes(rest!) || VERBOTEN.includes(code!) || VERBOTEN.includes(code!.slice(-1) + rest![0])) expect.fail(schild);
    if (rest!.length === 2) zwei++;
    if (i % 2 && gesammelt.includes(code!)) ausGesammelt++;
  }
  expect(zwei).toBeGreaterThan(70_000);
  expect(zwei).toBeLessThan(90_000);
  expect(ausGesammelt).toBeGreaterThan(35_000);
}, 60_000);

test('Zufallsschild auch an den Rändern des Zufalls', () => {
  for (const z of [0, 0.5, 0.999999999]) {
    expect(zufallsschild(kuerzel, ['S'], () => z)).toMatch(/^\S{1,3} [A-Z]{1,2}$/);
    // Steckbrief: nur dieses Kürzel
    expect(zufallsschild([{ code: 'QLB' }], [], () => z)).toMatch(/^QLB [A-Z]{1,2}$/);
  }
});
