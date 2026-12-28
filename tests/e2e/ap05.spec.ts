import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Abnahme AP-05: Karte, Sammlung, Steckbrief. Ohne Server: Konto und Sichtungen liegen direkt im Gerätespeicher.
// Ein Service Worker würde an page.route vorbei laden.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
test.setTimeout(90_000);

const BILDER = process.env.BILDER; // Ordner für Screenshots, sonst keine

type Eintrag = { code: string; n?: number; alt?: number; ort?: string | null };

async function starten(page: Page, eintraege: Eintrag[] = []) {
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 5, name: 'test', heimat: '03404' })));
  await page.goto('/sammlung');
  await expect(page.getByRole('heading', { name: 'Sammlung' })).toBeVisible({ timeout: 30_000 });
  if (!eintraege.length) return;
  await page.evaluate(async (eintraege) => {
    const db = await new Promise<IDBDatabase>((ok, nein) => {
      const a = indexedDB.open('kennzeichen-5');
      a.onsuccess = () => ok(a.result);
      a.onerror = () => nein(a.error);
    });
    const tx = db.transaction('sichtungen', 'readwrite');
    let i = 0;
    for (const e of eintraege) {
      for (let j = 0; j < (e.n ?? 1); j++) {
        // alt: Alter in Minuten; spätere Einträge der Liste sind älter
        const am = Date.now() - (e.alt ?? 0) * 60_000 - i++ * 10;
        const d = new Date(am);
        const tag = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        tx.objectStore('sichtungen').add({ id: crypto.randomUUID(), code: e.code, am, tag, ort: e.ort ?? null, geloescht: 0, offen: 0 });
      }
    }
    await new Promise<void>((ok, nein) => { tx.oncomplete = () => ok(); tx.onerror = () => nein(tx.error); });
    db.close();
  }, eintraege);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sammlung' })).toBeVisible({ timeout: 30_000 });
}

async function bild(page: Page, name: string, ganz = false) {
  if (!BILDER) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${BILDER}/${name}.png`, fullPage: ganz });
}

async function karte(page: Page) {
  await page.goto('/');
  await expect(page.locator('.karte path[data-ags]')).toHaveCount(401, { timeout: 30_000 });
}

async function steckbrief(page: Page, code: string) {
  await page.goto(`/steckbrief?k=${encodeURIComponent(code)}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 });
}

/** Breite des Inhalts über das Fenster hinaus */
const ueberstand = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const viel: Eintrag[] = [
  { code: 'QLB', ort: '05754' }, { code: 'F', n: 37, alt: 3000 }, { code: 'HH', n: 41, alt: 3100 }, { code: 'MOL', alt: 3200 },
  { code: 'WI', n: 26, alt: 3300 }, { code: 'KK', n: 2, alt: 3400 }, { code: 'OL', n: 11, alt: 3500 }, { code: 'B', n: 28, alt: 3600 },
  { code: 'MS', n: 34, alt: 3700 }, { code: 'GT', n: 30, alt: 3800 }, { code: 'H', n: 27, alt: 3900 }, { code: 'KS', n: 7, alt: 4000 }
];

test('Leere Sammlung: Karte und Sammlung zeigen den Anfang', async ({ page }) => {
  await starten(page);
  await expect(page.getByText('0 gesammelt, 717 noch offen')).toBeVisible();
  await karte(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('0 von 717 Kennzeichen');
  await expect(page.getByRole('link', { name: 'Trag dein erstes Kennzeichen ein' })).toHaveAttribute('href', '/eintragen');
  await expect(page.locator('.karte path[data-stufe]:not([data-stufe="0"])')).toHaveCount(0);
  await expect(page.getByRole('img', { name: '0 von 717 Kennzeichen gesammelt' })).toBeVisible();
  await bild(page, 'karte-leer');
  await page.goto('/sammlung');
  await page.getByRole('button', { name: 'Gesammelt' }).click();
  await expect(page.getByRole('link', { name: 'Trag dein erstes Kennzeichen ein' })).toBeVisible();
});

for (const fall of [
  { code: 'QLB', pfade: 1, punkte: 0, kreise: null },
  { code: 'MEL', pfade: 0, punkte: 1, kreise: null },
  { code: 'OS', pfade: 2, punkte: 0, kreise: ['03404', '03459'] }
]) {
  test(`Frisch eingetragen: ${fall.code} ist gelb`, async ({ page }) => {
    await starten(page, [{ code: fall.code }]);
    await karte(page);
    await expect(page.locator('.karte g.neu path')).toHaveCount(fall.pfade);
    await expect(page.locator('.karte g.neu circle')).toHaveCount(fall.punkte);
    const umrisse = await page.evaluate(async () => (await fetch('/daten/karte.json')).json());
    if (fall.code === 'QLB') await expect(page.locator('.karte g.neu path')).toHaveAttribute('d', umrisse.altkreise.Quedlinburg);
    for (const [i, ags] of (fall.kreise ?? []).entries()) await expect(page.locator('.karte g.neu path').nth(i)).toHaveAttribute('d', umrisse.kreise[ags]);
    await expect(page.getByText('Gerade eben entdeckt')).toBeVisible();
    await bild(page, `karte-neu-${fall.code}`);
  });
}

test('Karte: Antippen öffnet das häufigste Kürzel, sonst das Hauptkürzel', async ({ page }) => {
  await starten(page, [{ code: 'WR', n: 2, alt: 3000 }, ...viel]);
  await karte(page);
  await bild(page, 'karte-390');
  for (const [w, h] of [[360, 640], [430, 932]] as const) {
    await page.setViewportSize({ width: w, height: h });
    expect(await ueberstand(page)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
    await bild(page, `karte-${w}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const tippen = (ags: string) => page.locator(`.karte path[data-ags="${ags}"]`).dispatchEvent('click');
  await tippen('15085'); // Harz: WR zweimal, QLB einmal
  await expect(page).toHaveURL(/k=WR$/);
  await page.goBack();
  await expect(page.locator('.karte path[data-ags]')).toHaveCount(401);
  await tippen('09662'); // Schweinfurt, nichts gesehen
  await expect(page).toHaveURL(/k=SW$/);
});

test('Sammlung: Reihenfolge, Filter und Suche', async ({ page }) => {
  await starten(page, viel);
  const schilder = page.locator('.raster a');
  await expect(schilder).toHaveCount(717);
  await expect(schilder.first()).toContainText('QLB');
  await expect(schilder.nth(1)).toContainText('F');
  await expect(page.getByText('12 gesammelt, 705 noch offen')).toBeVisible();
  await bild(page, 'sammlung-alle-390');
  await page.getByRole('button', { name: 'Gesammelt' }).click();
  await expect(schilder).toHaveCount(12);
  await expect(page.getByText('So oft hast du sie gesehen')).toBeVisible();
  await bild(page, 'sammlung-gesammelt-390');
  await page.getByRole('button', { name: 'Fehlt noch' }).click();
  await expect(schilder).toHaveCount(705);
  await expect(schilder.first()).toContainText(/^\s*A\s/);
  await expect(page.getByText('So viele Punkte bringt der erste Fund')).toBeVisible();
  await bild(page, 'sammlung-fehlt-390');
  await page.getByRole('button', { name: 'Alle' }).click();
  const suche = page.getByRole('searchbox', { name: 'Suchen nach Kennzeichen oder Ort' });
  const funde: string[][] = [];
  for (const wort of ['goettingen', 'Göttingen', 'GÖ']) {
    await suche.fill(wort);
    funde.push(await schilder.locator('.code').allTextContents());
  }
  expect(funde[0]).toContain('GÖ');
  expect(funde[1]).toEqual(funde[0]);
  expect(funde[2]).toEqual(funde[0]);
  await bild(page, 'sammlung-suche-390');
  await suche.fill('xyzxyz');
  await expect(page.getByText('Nichts gefunden')).toBeVisible();
  await suche.fill('');
  for (const [w, h] of [[360, 640], [430, 932]] as const) {
    await page.setViewportSize({ width: w, height: h });
    expect(await ueberstand(page)).toBe(0);
    await bild(page, `sammlung-${w}`);
  }
});

test('Sammlung: Zurück aus dem Steckbrief behält Filter und Stelle', async ({ page }) => {
  await starten(page, viel);
  await page.getByRole('button', { name: 'Fehlt noch' }).click();
  await page.mouse.wheel(0, 4000);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(3000);
  const ziel = page.locator('.raster a').nth(150);
  await ziel.scrollIntoViewIfNeeded();
  const y = await page.evaluate(() => scrollY);
  await ziel.click();
  await expect(page).toHaveURL(/steckbrief/, { timeout: 30_000 });
  await page.getByRole('link', { name: 'Zurück' }).click();
  await expect(page).toHaveURL(/sammlung/);
  await expect(page.getByRole('button', { name: 'Fehlt noch' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => page.evaluate((y) => Math.abs(scrollY - y), y)).toBeLessThan(250);
});

test('Sammlung scrollt bei vierfach gedrosselter CPU flüssig', async ({ page }) => {
  await starten(page, viel);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const zeiten = await page.evaluate(async () => {
    const zeiten: number[] = [];
    let davor = performance.now();
    for (let i = 0; i < 120; i++) {
      scrollBy(0, 120);
      await new Promise((ok) => requestAnimationFrame(ok));
      const jetzt = performance.now();
      zeiten.push(jetzt - davor);
      davor = jetzt;
    }
    return zeiten.sort((a, b) => a - b);
  });
  const median = zeiten[60]!;
  const p95 = zeiten[114]!;
  console.log(`Bildzeit beim Scrollen: Median ${median.toFixed(1)} ms, 95 % ${p95.toFixed(1)} ms`);
  expect(median).toBeLessThan(34);
});

for (const fall of [
  { code: 'QLB', titel: 'Quedlinburg', zeile: 'Landkreis Harz, Sachsen-Anhalt', zahl: '26.267', weitere: ['HBS', 'HZ', 'WR'], in: 'Auch im Landkreis Harz', lage: 1 },
  { code: 'OS', titel: 'Osnabrück', zeile: 'Stadt Osnabrück und Landkreis Osnabrück, Niedersachsen', zahl: 'rund 285.700', weitere: ['BSB', 'MEL', 'WTL'], in: 'Auch in diesen Kreisen', lage: 2 },
  { code: 'M', titel: 'München', zeile: 'Stadt München und Landkreis München, Bayern', zahl: 'rund 1.069.200', weitere: ['AIB', 'MU', 'MUC', 'WOR'], in: 'Auch in diesen Kreisen', lage: 2 },
  { code: 'BK', titel: 'Börde', zeile: 'Landkreis Börde, Sachsen-Anhalt; Rems-Murr-Kreis und Landkreis Schwäbisch Hall, Baden-Württemberg', zahl: 'rund 130.200', weitere: ['BÖ', 'CR', 'HDL', 'OC', 'OK', 'SHA', 'WMS', 'WN', 'WZL'], in: 'Auch in diesen Kreisen', lage: 3 },
  { code: 'HH', titel: 'Hamburg', zeile: 'Hamburg', zahl: 'rund 1.357.700', weitere: [], in: null, lage: 1 },
  { code: 'LE', titel: 'Lemgo', zeile: 'Kreis Lippe, Nordrhein-Westfalen', zahl: '296', weitere: ['DT', 'LIP'], in: 'Auch im Kreis Lippe', lage: 1 }
]) {
  test(`Steckbrief ${fall.code}`, async ({ page }) => {
    await starten(page);
    await steckbrief(page, fall.code);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(fall.titel);
    await expect(page.locator('.kreise')).toHaveText(fall.zeile);
    await expect(page.locator('dd').first()).toHaveText(fall.zahl);
    await expect(page.locator('.schilder .code')).toHaveText(fall.weitere);
    if (fall.in) await expect(page.getByRole('heading', { name: fall.in })).toBeVisible();
    await expect(page.locator('.lage .lage path, .lage svg g path')).toHaveCount(fall.lage);
    await expect(page.getByText('Noch nicht gesehen')).toBeVisible();
    expect(await ueberstand(page)).toBe(0);
    for (const breite of [360, 390]) {
      await page.setViewportSize({ width: breite, height: 844 });
      // Die drei Zahlen dürfen sich nicht überlappen und bleiben im Rand
      const enden = await page.locator('dl > div').evaluateAll((es) => es.map((e) => {
        const r = document.createRange();
        r.selectNodeContents(e);
        const b = r.getBoundingClientRect();
        return [b.left, b.right];
      }));
      expect(enden[0]![1]!).toBeLessThan(enden[1]![0]!);
      expect(enden[1]![1]!).toBeLessThan(enden[2]![0]!);
      expect(enden[2]![1]!).toBeLessThanOrEqual(breite - 19);
    }
    await bild(page, `steckbrief-${fall.code}`, true);
  });
}

test('Steckbrief: eigener Stand mit Zeit und Fundort, Liste aller Sichtungen', async ({ page }) => {
  await starten(page, [{ code: 'QLB', ort: '05754' }, { code: 'QLB', alt: 2 * 1440 }, { code: 'QLB', alt: 9 * 1440, ort: '15085' }]);
  await steckbrief(page, 'QLB');
  await expect(page.getByText('3× gesehen')).toBeVisible();
  await expect(page.getByText('noch 2× bis Silber')).toBeVisible();
  const letzte = page.getByRole('button', { name: /^Heute, \d\d:\d\d in Kreis Gütersloh$/ });
  await expect(letzte).toHaveAttribute('aria-expanded', 'false');
  await letzte.click();
  const liste = page.getByRole('list', { name: 'Alle Sichtungen' }).getByRole('listitem');
  await expect(liste).toHaveCount(3);
  await expect(liste.nth(0)).toContainText('in Kreis Gütersloh');
  await expect(liste.nth(1)).not.toContainText(' in ');
  await expect(liste.nth(1).locator('svg')).toHaveCount(0);
  await expect(liste.nth(2)).toContainText('in Kreis Harz');
  await expect(liste.nth(2)).toContainText('zuerst gesehen');
  await expect(page.getByText('zuerst gesehen')).toHaveCount(1);
  await bild(page, 'steckbrief-liste', true);
  for (const [w, h] of [[360, 640], [430, 932]] as const) {
    await page.setViewportSize({ width: w, height: h });
    expect(await ueberstand(page)).toBe(0);
    await bild(page, `steckbrief-${w}`);
  }
});

test('Steckbrief: Ortstext mit Quelle', async ({ page }) => {
  await page.route('**/daten/ortstexte.json', (r) =>
    r.fulfill({ json: { QLB: { text: 'Die Altstadt hat rund 2.000 Fachwerkhäuser.', url: 'https://de.wikipedia.org/wiki/Quedlinburg', titel: 'Quedlinburg', lizenz: 'CC BY-SA 4.0', abgerufen: '2026-12-28' } } })
  );
  await starten(page);
  await steckbrief(page, 'QLB');
  await expect(page.getByText('Die Altstadt hat rund 2.000 Fachwerkhäuser.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Wikipedia' })).toHaveAttribute('href', 'https://de.wikipedia.org/wiki/Quedlinburg');
  await expect(page.getByRole('link', { name: 'CC BY-SA 4.0' })).toHaveAttribute('href', /creativecommons\.org\/licenses\/by-sa\/4\.0/);
  await expect(page.getByText('QLB ist ein Altkennzeichen. Der Kreis heißt heute Landkreis Harz.')).toBeVisible();
  await steckbrief(page, 'HH');
  await expect(page.getByRole('heading', { name: 'Gut zu wissen' })).toHaveCount(0);
});

test('Nochmal gesehen trägt sofort ein und zeigt den Treffer', async ({ page }) => {
  await starten(page, [{ code: 'QLB', alt: 3000 }]);
  await steckbrief(page, 'QLB');
  await page.getByRole('button', { name: 'Nochmal gesehen' }).click();
  await expect(page.getByRole('heading', { name: 'Schon wieder Quedlinburg!' })).toBeVisible();
  await page.getByRole('link', { name: 'Steckbrief' }).click();
  await expect(page.getByText('2× gesehen')).toBeVisible();
});

test('Unbekanntes Kürzel führt zur Karte', async ({ page }) => {
  await starten(page);
  for (const adresse of ['/steckbrief?k=XXX', '/steckbrief']) {
    await page.goto(adresse);
    await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
    await expect(page.locator('.karte path[data-ags]')).toHaveCount(401);
  }
});

test('axe und 44 px auf allen drei Seiten', async ({ page }) => {
  await starten(page, viel);
  for (const [name, oeffnen] of [
    ['karte', () => karte(page)],
    ['sammlung', async () => { await page.goto('/sammlung'); await expect(page.locator('.raster a').first()).toBeVisible(); }],
    ['steckbrief', () => steckbrief(page, 'QLB')]
  ] as const) {
    await oeffnen();
    await page.evaluate(() => document.fonts.ready);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'), name).toEqual([]);
    const zuKlein = await page.locator('a, button, label').evaluateAll((es) =>
      es.map((e) => ({ t: e.textContent?.trim(), r: e.getBoundingClientRect() })).filter(({ r }) => r.width && (r.width < 43.9 || r.height < 43.9)).map(({ t }) => t)
    );
    expect(zuKlein, name).toEqual([]);
  }
});
