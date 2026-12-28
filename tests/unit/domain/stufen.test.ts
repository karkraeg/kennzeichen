import { expect, test } from 'vitest';
import { naechsteStufe, stufeVon, STUFEN_NAMEN } from '../../../src/lib/domain/stufen.ts';

test('Grenzen der Stufen', () => {
  expect([0, 1, 4, 5, 24, 25, 1000].map(stufeVon)).toStrictEqual([0, 1, 1, 2, 2, 3, 3]);
  expect(STUFEN_NAMEN).toStrictEqual(['offen', 'Bronze', 'Silber', 'Gold']);
});

test('nächste Stufe mit Name und fehlender Anzahl', () => {
  expect(naechsteStufe(0)).toStrictEqual({ stufe: 1, name: 'Bronze', fehlt: 1 });
  expect(naechsteStufe(1)).toStrictEqual({ stufe: 2, name: 'Silber', fehlt: 4 });
  expect(naechsteStufe(5)).toStrictEqual({ stufe: 3, name: 'Gold', fehlt: 20 });
  expect(naechsteStufe(25)).toBeNull();
});
