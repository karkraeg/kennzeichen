import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Abnahme AP-03 gegen die Musterseite /entwurf. Entfällt mit ihr in AP-10.
test.use({ viewport: { width: 390, height: 844 } });

async function oeffnen(page: Page, ansicht = '') {
  await page.goto('/entwurf' + (ansicht && `?ansicht=${ansicht}`));
  await expect(page.locator('.karte path[data-ags]')).toHaveCount(401, { timeout: 20_000 });
  await page.evaluate(() => document.fonts.ready);
}

test('Bedienelemente sind mindestens 44 px groß', async ({ page }) => {
  await oeffnen(page);
  const zuKlein = await page.locator('a, button, input').evaluateAll((elemente) =>
    elemente
      .map((e) => ({ name: e.getAttribute('aria-label') ?? e.textContent?.trim(), r: e.getBoundingClientRect() }))
      .filter(({ r }) => r.width < 43.9 || r.height < 43.9)
      .map(({ name, r }) => `${name}: ${r.width} × ${r.height}`)
  );
  expect(zuKlein).toEqual([]);
});

test('Jedes Bedienelement zeigt den Fokus', async ({ page }) => {
  await oeffnen(page);
  const anzahl = await page.locator('a, button:not(:disabled), input').count();
  for (let i = 0; i < anzahl; i++) {
    await page.keyboard.press('Tab');
    const sichtbar = await page.evaluate(() => {
      const e = document.activeElement!;
      return [e, e.closest('.eingabe')].some((x) => {
        if (!x) return false;
        const s = getComputedStyle(x);
        return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2;
      });
    });
    expect(sichtbar, await page.evaluate(() => document.activeElement!.outerHTML.slice(0, 120))).toBe(true);
  }
});

test('axe findet keine schweren Verstöße', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await oeffnen(page);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});

test('Karte baut bei vierfach gedrosselter CPU in unter 100 ms auf', async ({ page }) => {
  await oeffnen(page, 'messung');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const zeiten: number[] = [];
  for (let i = 0; i < 5; i++) {
    zeiten.push(await page.evaluate(async () => {
      const knopf = [...document.querySelectorAll('button')].find((b) => b.textContent === 'Karte neu aufbauen')!;
      const bild = () => new Promise((fertig) => requestAnimationFrame(() => setTimeout(fertig)));
      knopf.click();
      await bild();
      const start = performance.now();
      knopf.click();
      // Svelte hängt die Pfade in einer Mikroaufgabe ein, danach Stil und Layout erzwingen
      await Promise.resolve();
      const n = document.querySelectorAll('.karte path[data-ags]').length;
      document.querySelector('.karte svg')!.getBoundingClientRect();
      if (n !== 401) throw new Error(`nur ${n} Pfade`);
      await bild();
      return performance.now() - start;
    }));
  }
  const median = zeiten.sort((a, b) => a - b)[2]!;
  console.log('Aufbau der Karte in ms:', zeiten.map(Math.round).join(', '));
  expect(median).toBeLessThan(100);
});

test('Farbwechsel behält die Pfade', async ({ page }) => {
  await oeffnen(page, 'messung');
  const pfad = await page.locator('.karte path[data-stufe="3"]').first().getAttribute('data-ags');
  const element = (await page.$(`.karte path[data-ags="${pfad}"]`))!;
  const vorher = await element.evaluate((e) => getComputedStyle(e).fill);
  await page.getByRole('button', { name: 'Farben wechseln' }).click();
  await expect(page.locator(`.karte path[data-ags="${pfad}"]`)).toHaveAttribute('data-stufe', '0');
  expect(await element.evaluate((e) => e.isConnected)).toBe(true);
  expect(await element.evaluate((e) => getComputedStyle(e).fill)).not.toBe(vorher);
});

/** Bildschirmpunkt zu einer Stelle der Karte */
function punkt(page: Page, x: number, y: number) {
  return page.evaluate(([x, y]) => {
    const m = document.querySelector<SVGSVGElement>('.karte svg')!.getScreenCTM()!;
    const p = new DOMPoint(x, y).matrixTransform(m);
    return { x: p.x, y: p.y };
  }, [x, y] as const);
}

/** Geht vom Start in eine Richtung, bis der Finger nicht mehr auf dem Kreis liegt */
function rand(page: Page, start: { x: number; y: number }, dx: number, dy: number, ags: string) {
  return page.evaluate(([p, dx, dy, ags]) => {
    let { x, y } = p;
    while (document.elementFromPoint(x, y)?.getAttribute('data-ags') === ags) { x += dx; y += dy; }
    return { x, y };
  }, [start, dx, dy, ags] as const);
}

test('Antippen trifft kleine Stadtkreise und ihre Nachbarn', async ({ page }) => {
  await oeffnen(page, 'messung');
  const wahl = page.getByTestId('wahl');

  // Schweinfurt liegt ganz im Landkreis Schweinfurt
  const mitte = await punkt(page, 181.4, 346.6);
  await page.touchscreen.tap(mitte.x, mitte.y);
  await expect(wahl).toHaveText('09662');
  const daneben = await rand(page, mitte, 1, 0, '09662');
  await page.touchscreen.tap(daneben.x + 1, daneben.y);
  await expect(wahl).toHaveText('09678');

  // Fehlgriff nördlich von Flensburg, außerhalb Deutschlands: nächster Mittelpunkt
  const flensburg = await punkt(page, 148.6, 20.3);
  const draussen = await rand(page, flensburg, 0, -1, '01001');
  expect(await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.hasAttribute('data-ags'), draussen)).toBe(false);
  await page.touchscreen.tap(draussen.x, draussen.y - 2);
  await expect(wahl).toHaveText('01001');

  // weiter als 24 px von jedem Mittelpunkt passiert nichts
  const fern = await punkt(page, 370, 30);
  await page.touchscreen.tap(fern.x, fern.y);
  await expect(wahl).toHaveText('01001');
});
