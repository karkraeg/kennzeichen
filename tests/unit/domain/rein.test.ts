import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

test('die Domäne importiert nichts von außerhalb und kennt weder Uhr noch Zufall', () => {
  const ordner = 'src/lib/domain';
  for (const datei of readdirSync(ordner, { recursive: true, encoding: 'utf8' }).filter((d) => d.endsWith('.ts'))) {
    const text = readFileSync(`${ordner}/${datei}`, 'utf8');
    for (const [, ziel] of text.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*['"]([^'"]+)['"]/g)) expect(ziel, datei).toMatch(/^\.\/[\w-]+\.ts$/);
    expect(text, datei).not.toMatch(/Date\.now|new Date\(\)|Math\.random|\b(window|document|localStorage|indexedDB|fetch)\b/);
  }
});
