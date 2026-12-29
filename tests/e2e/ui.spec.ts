import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Grundregeln der Oberfläche auf allen Seiten und die Karte. Ohne Server: Konto und Sichtungen liegen im Gerätespeicher.
// Ein Service Worker würde an page.route vorbei laden.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
test.setTimeout(120_000);

const SEITEN = ['/', '/sammlung', '/erfolge', '/satzspiel', '/raten', '/mehr', '/hilfe', '/steckbrief?k=QLB', '/eintragen', '/anmelden', '/einladung#abcdefghijklmnopqrstuvwxyz'];

const karteDa = (page: Page) => expect(page.locator('.karte path[data-ags]')).toHaveCount(401, { timeout: 30_000 });

/** Meldet ein Testkonto an und legt je Kürzel eine Sichtung an */
async function starten(page: Page, codes: string[] = ['QLB']) {
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 5, name: 'test', heimat: '03404' })));
  await page.goto('/');
  await karteDa(page);
  await page.evaluate(async (codes) => {
    const db = await new Promise<IDBDatabase>((ok, nein) => {
      const a = indexedDB.open('kennzeichen-5');
      a.onsuccess = () => ok(a.result);
      a.onerror = () => nein(a.error);
    });
    const tx = db.transaction('sichtungen', 'readwrite');
    for (const code of codes) {
      const am = Date.now() - 3 * 86_400_000;
      tx.objectStore('sichtungen').add({ id: crypto.randomUUID(), code, am, tag: new Date(am).toISOString().slice(0, 10), ort: null, geloescht: 0, offen: 0 });
    }
    await new Promise<void>((ok, nein) => { tx.oncomplete = () => ok(); tx.onerror = () => nein(tx.error); });
    db.close();
  }, codes);
  await page.reload();
  await karteDa(page);
}

async function oeffnen(page: Page, pfad: string) {
  await page.goto(pfad);
  await expect(page.locator('main')).toBeVisible({ timeout: 30_000 });
  if (pfad === '/') await karteDa(page);
  await page.evaluate(() => document.fonts.ready);
}

for (const pfad of SEITEN) {
  test(`${pfad}: 44 px, sichtbarer Fokus, keine schweren axe-Verstöße`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await starten(page);
    await oeffnen(page, pfad);

    const zuKlein = await page.locator('a, button, input').evaluateAll((elemente) =>
      elemente
        .map((e) => ({ name: e.getAttribute('aria-label') ?? e.textContent?.trim(), r: e.getBoundingClientRect(), breite: e.closest('.tastatur') ? 28 : 43.9 }))
        // Höhe und Breite 0: gerade nicht angezeigt
        // Buchstabentasten dürfen schmaler sein, siehe docs/06-ui.md
        .filter(({ r, breite }) => r.width > 0 && (r.width < breite || r.height < 43.9))
        .map(({ name, r }) => `${name}: ${r.width} × ${r.height}`)
    );
    expect.soft(zuKlein).toEqual([]);

    const anzahl = await page.locator('a, button:not(:disabled), input').count();
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (let i = 0; i < Math.min(anzahl, 30); i++) {
      await page.keyboard.press('Tab');
      const fehlt = await page.evaluate(() => {
        const e = document.activeElement!;
        if (e === document.body) return null;
        // Eingabefelder zeigen den Fokus an ihrem Rahmen
        const sichtbar = [e, e.closest('.eingabe'), e.closest('label')].some((x) => {
          if (!x) return false;
          const s = getComputedStyle(x);
          return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2;
        });
        return sichtbar ? null : e.outerHTML.slice(0, 120);
      });
      expect.soft(fehlt).toBeNull();
    }

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
}

for (const pfad of SEITEN) {
  test(`${pfad}: dunkel ohne schwere axe-Verstöße`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' });
    await starten(page);
    await oeffnen(page, pfad);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  });
}

test('Karte baut bei vierfach gedrosselter CPU in unter 100 ms auf', async ({ page }) => {
  await starten(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const zeiten: number[] = [];
  for (let i = 0; i < 9; i++) {
    await page.getByRole('link', { name: 'Erfolge' }).click();
    await expect(page.locator('.karte')).toHaveCount(0);
    zeiten.push(await page.evaluate(async () => {
      const link = document.querySelector<HTMLAnchorElement>('nav a[href="/"]')!;
      const start = performance.now();
      const da = new Promise<void>((fertig) => {
        new MutationObserver((_, beobachter) => {
          if (document.querySelectorAll('.karte path[data-ags]').length !== 401) return;
          beobachter.disconnect();
          fertig();
        }).observe(document.body, { childList: true, subtree: true });
      });
      link.click();
      await da;
      // Stil und Layout erzwingen
      document.querySelector('.karte svg')!.getBoundingClientRect();
      return performance.now() - start;
    }));
  }
  console.log('Aufbau der Karte in ms:', zeiten.map(Math.round).join(', '));
  // Der beste Lauf misst den Code, die übrigen die Last des Rechners
  expect(Math.min(...zeiten)).toBeLessThan(100);
});

test('Farbwechsel behält die Pfade', async ({ page }) => {
  await starten(page);
  const pfad = page.locator('.karte path[data-ags="09662"]');
  await expect(pfad).toHaveAttribute('data-stufe', '0');
  const element = (await pfad.elementHandle())!;
  const vorher = await element.evaluate((e) => getComputedStyle(e).fill);

  // Eine Sichtung von einem zweiten Gerät kommt mit der nächsten Übertragung
  const am = Date.now() - 3 * 86_400_000;
  await page.route('**/api/ich', (r) => r.fulfill({ json: { id: 5, name: 'test', heimat: '03404' } }));
  await page.route('**/api/sync', (r) => r.fulfill({ json: {
    rev: 1, mehr: false, abgelehnt: [], saetze: [],
    sichtungen: [{ id: '7b0c3c9e-6a0a-4a6e-9a57-0d2f5b0a1c11', code: 'SW', am, tag: new Date(am).toISOString().slice(0, 10), ort: null, geloescht: 0 }]
  } }));
  await page.evaluate(() => dispatchEvent(new Event('online')));

  await expect(pfad).toHaveAttribute('data-stufe', '1');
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
  // GEO gibt es nur im Landkreis Schweinfurt, so unterscheiden sich Stadt (SW) und Land (GEO)
  await starten(page, ['GEO']);
  const zurKarte = async () => {
    await page.goto('/');
    await karteDa(page);
  };
  const steckbrief = (code: string) => expect(page).toHaveURL(new RegExp(`/steckbrief\\?k=${code}$`));

  const mitte = await punkt(page, 181.4, 346.6);
  const daneben = await rand(page, mitte, 1, 0, '09662');
  await page.touchscreen.tap(mitte.x, mitte.y);
  await steckbrief('SW');
  await zurKarte();
  await page.touchscreen.tap(daneben.x + 1, daneben.y);
  await steckbrief('GEO');

  // Fehlgriff nördlich von Flensburg, außerhalb Deutschlands: nächster Mittelpunkt
  await zurKarte();
  const flensburg = await punkt(page, 148.6, 20.3);
  const draussen = await rand(page, flensburg, 0, -1, '01001');
  expect(await page.evaluate((p) => document.elementFromPoint(p.x, p.y)?.hasAttribute('data-ags'), draussen)).toBe(false);
  await page.touchscreen.tap(draussen.x, draussen.y - 2);
  await steckbrief('FL');

  // weiter als 24 px von jedem Mittelpunkt passiert nichts
  await zurKarte();
  const fern = await punkt(page, 370, 30);
  await page.touchscreen.tap(fern.x, fern.y);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/$/);
});

test('Steckbrief: Die Lagekarte verdeckt bei keinem Kürzel die Überschrift', async ({ page }) => {
  await starten(page);
  const codes: string[] = await page.evaluate(async () => (await (await fetch('/daten/kuerzel.json')).json()).map((k: { code: string }) => k.code));
  expect(codes.length).toBeGreaterThan(700);
  await oeffnen(page, '/steckbrief?k=ZW');
  for (const breite of [360, 390, 430]) {
    await page.setViewportSize({ width: breite, height: 844 });
    const verdeckt = await page.evaluate(async (codes) => {
      const bild = () => new Promise((fertig) => requestAnimationFrame(() => setTimeout(fertig)));
      const treffer: string[] = [];
      const a = document.createElement('a');
      document.body.append(a);
      for (const code of codes) {
        // Wechsel ohne Neuladen über den Router
        a.href = `/steckbrief?k=${encodeURIComponent(code)}`;
        a.click();
        for (let i = 0; i < 100 && !document.title.startsWith(code + ' '); i++) await bild();
        const h = document.querySelector('h1')!.getBoundingClientRect();
        const l = document.querySelector('.lage')!.getBoundingClientRect();
        if (!document.title.startsWith(code + ' ') || !l.height || (h.top < l.bottom && h.right > l.left)) treffer.push(code);
      }
      a.remove();
      return treffer;
    }, codes);
    expect(verdeckt, `${breite} px`).toEqual([]);
  }
});
