import AxeBuilder from '@axe-core/playwright';
import { expect as erwarten, test, type Page } from '@playwright/test';

// Abnahme AP-07. Das Konto liegt nur auf dem Gerät, die Schnittstelle ist abgeschaltet (wie ohne Netz).
test.use({ viewport: { width: 390, height: 844 } });
// Der Entwicklungsserver lädt beim ersten Aufruf lange.
test.describe.configure({ timeout: 90_000 });
const expect = erwarten.configure({ timeout: 20_000 });

const BILDER = 'test-results/ap07';
const OSNABRUECK = '03404';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript((heimat) => localStorage.setItem('konto', JSON.stringify({ id: 7, name: 'Test', heimat })), OSNABRUECK);
});

type Eintraege = { sichtungen?: { code: string; am: number; tag: string }[]; saetze?: { code: string; text: string; am: number }[] };

/** Schreibt direkt in den Gerätespeicher; die App hat ihn beim ersten Laden angelegt. */
async function fuellen(page: Page, { sichtungen = [], saetze = [] }: Eintraege) {
  await page.goto('/erfolge');
  await expect(page.getByRole('heading', { name: 'Erfolge' })).toBeVisible();
  await page.evaluate(async ([sichtungen, saetze]) => {
    const db = await new Promise<IDBDatabase>((ja, nein) => {
      const a = indexedDB.open('kennzeichen-7');
      a.onsuccess = () => ja(a.result);
      a.onerror = () => nein(a.error);
    });
    const t = db.transaction(['sichtungen', 'saetze'], 'readwrite');
    for (const s of sichtungen) t.objectStore('sichtungen').put({ id: crypto.randomUUID(), ort: null, geloescht: 0, offen: 1, ...s });
    for (const s of saetze) t.objectStore('saetze').put({ id: crypto.randomUUID(), geloescht: 0, offen: 1, ...s });
    await new Promise((ja) => (t.oncomplete = ja));
    db.close();
  }, [sichtungen, saetze] as const);
}

async function bild(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${BILDER}/${name}.png` });
}

async function inDreiGroessen(page: Page, name: string) {
  for (const [breite, hoehe] of [[390, 844], [360, 640], [430, 932]] as const) {
    await page.setViewportSize({ width: breite, height: hoehe });
    await bild(page, `${name}-${breite}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(breite);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
}

const sichtung = (code: string, i: number, tag = '2026-05-01') => ({ code, am: Date.parse('2026-05-01T08:00:00Z') + i * 60_000, tag });

test('Erfolge ohne Daten', async ({ page }) => {
  await page.goto('/erfolge');
  await expect(page.getByText('Noch kein Erfolg. Der erste kommt mit dem ersten Kennzeichen.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Fast geschafft' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Schon erreicht' })).toHaveCount(0);
  await inDreiGroessen(page, 'erfolge-leer');
  await axe(page);
});

test('Erfolge mit einem Erfolg', async ({ page }) => {
  await fuellen(page, { sichtungen: [sichtung('F', 0)] });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Erster Fund' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Schon erreicht' })).toHaveCount(0);
  await inDreiGroessen(page, 'erfolge-einer');
});

test('Erfolge mit vielen Erfolgen', async ({ page }) => {
  await page.goto('/erfolge');
  const codes: string[] = await page.evaluate(async () => (await (await fetch('/daten/kuerzel.json')).json()).map((k: { code: string }) => k.code));
  const sichtungen = codes.slice(0, 260).map((c, i) => sichtung(c, i));
  for (const [j, c] of ['MG', 'F'].entries()) for (let i = 0; i < 26; i++) sichtungen.push(sichtung(c, 1000 + j * 100 + i, '2026-05-02'));
  await fuellen(page, { sichtungen });
  await page.reload();
  await expect(page.getByRole('heading', { name: /^Stammgast/ })).toBeVisible();
  await expect(page.getByText(/^F schon \d+× gesehen\. Mehr als Gold geht nicht\.$/)).toBeVisible();
  await inDreiGroessen(page, 'erfolge-viele');
  await page.screenshot({ path: `${BILDER}/erfolge-viele-ganz.png`, fullPage: true });
  await axe(page);
});

const felder = (page: Page) => page.getByRole('textbox', { name: /^Wort mit/ });
const namen = (page: Page) => felder(page).evaluateAll((es) => es.map((e) => e.getAttribute('aria-label')!.slice(-1)).join(''));

async function eintippen(page: Page, text: string) {
  await page.getByRole('button', { name: 'Neues Schild' }).click();
  await page.getByLabel('Buchstaben vom Schild').fill(text);
  await page.getByRole('button', { name: 'Übernehmen' }).click();
}

test('Eigenes Schild eintippen', async ({ page }) => {
  await page.goto('/satzspiel');
  for (const text of ['OS KA 123', 'os-ka', 'os ka 12e']) {
    await eintippen(page, text);
    await expect(page.getByRole('dialog')).toBeHidden();
    expect(await namen(page)).toBe('OSKA');
  }
  await eintippen(page, 'QQQ AB');
  await expect(page.getByRole('alert')).toHaveText('Dieses Kennzeichen gibt es nicht.');
  await bild(page, 'satzspiel-blatt');
  await axe(page);
  await page.getByLabel('Buchstaben vom Schild').fill('OSKA');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.getByRole('alert')).toHaveText('Schreib es so: OS KA');
  await page.getByRole('button', { name: 'Zufällig' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(felder(page).first()).toBeVisible();
});

test('Satz behalten, übertragen und löschen', async ({ page }) => {
  await fuellen(page, {
    saetze: [
      { code: 'HH', text: 'Hundert Hasen mögen Obst', am: 1 },
      { code: 'QLB', text: 'Quallen lieben bunte Taschen', am: 2 }
    ]
  });
  await page.goto('/satzspiel');
  await eintippen(page, 'OS KA');
  const knopf = page.getByRole('button', { name: 'Satz behalten' });
  await expect(knopf).toBeDisabled();
  await expect(page.getByText('Hier fehlt noch ein Wort mit O.')).toBeVisible();
  await bild(page, '07b');
  for (const [i, wort] of ['Oma', 'sucht', 'keine', 'Ananas'].entries()) await felder(page).nth(i).fill(wort);
  await expect(page.getByText('Passt! Alle Anfangsbuchstaben stimmen.')).toBeVisible();
  await bild(page, '07a');
  await axe(page);

  // Das Netz kommt zurück: Die Übertragung wird mitgeschnitten.
  await page.route('**/api/ich', (r) => r.fulfill({ json: { id: 7, name: 'Test', heimat: OSNABRUECK } }));
  const gesendet = page.waitForRequest((r) => r.url().endsWith('/api/sync') && !!r.postData()?.includes('Oma sucht keine Ananas'), { timeout: 20_000 });
  await knopf.click();
  await gesendet;
  await expect(page.getByRole('listitem').first()).toContainText('OS KA');
  await expect(felder(page).first()).toHaveValue('');

  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Satz „Oma sucht keine Ananas“ löschen' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole('listitem')).toHaveCount(2);
});

test('Zwei bis fünf Buchstaben passen auf 360 × 640', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/satzspiel');
  for (const schild of ['F A', 'F AB', 'OS KA', 'QLB TU']) {
    await eintippen(page, schild);
    await expect(felder(page)).toHaveCount(schild.length - 1);
    const kaesten = await page.locator('header, .erklaerung, .woerter label, .meldung, .behalten, nav').evaluateAll((es) =>
      es.map((e) => e.getBoundingClientRect()).map((r) => [r.top, r.bottom])
    );
    for (let i = 1; i < kaesten.length; i++) expect(kaesten[i]![0]).toBeGreaterThanOrEqual(kaesten[i - 1]![1]! - 0.5);
    await bild(page, `satzspiel-${schild.length - 1}-buchstaben`);
  }
});

test('Aufruf vom Steckbrief nutzt dessen Kürzel', async ({ page }) => {
  await page.goto('/satzspiel?k=QLB');
  await expect(felder(page).first()).toBeVisible();
  expect(await namen(page)).toMatch(/^QLB[A-Z]{1,2}$/);
  await inDreiGroessen(page, 'satzspiel-steckbrief');
  await page.goto('/satzspiel?k=XYZ');
  await expect(page).toHaveURL(/\/$/, { timeout: 15_000 });
});
