import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// Abnahme AP-06. Legt je Test ein eigenes Konto in DB_PFAD an; das muss die Datenbank des geprüften Servers sein.
test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
const DB_PFAD = process.env.DB_PFAD ?? (process.env.BASIS_URL ? 'var/ap06.sqlite' : 'var/e2e.sqlite');
const KENNWORT = 'geheim-geheim-6';
const GUETERSLOH = { latitude: 51.906, longitude: 8.379 };

let nr = 0;
async function anmelden(page: Page) {
  const name = `ap06-${Date.now()}-${nr++}`;
  execFileSync('node', ['scripts/konto.mjs', 'anlegen', name], { env: { ...process.env, DB_PFAD, KENNWORT } });
  await page.goto('/anmelden');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Kennwort').fill(KENNWORT);
  await page.getByLabel('Kennwort').press('Enter');
  await expect(page).toHaveURL(/\/$/);
  return name;
}
const feld = (page: Page) => page.getByLabel('Kennzeichen, ein bis drei Buchstaben');
const titel = (page: Page) => page.getByRole('heading', { level: 1 });
const gesehen = (page: Page) => page.getByRole('button', { name: /gesehen$|Kennzeichen fehlt noch/ });
const naechstes = (page: Page) => page.getByRole('button', { name: 'Nächstes' }).click();
async function eintragen(page: Page, code: string) {
  await feld(page).fill(code);
  await feld(page).press('Enter');
  await expect(page.getByRole('button', { name: 'Nächstes' })).toBeVisible();
}
const zeilen = (page: Page) => page.getByRole('listitem');
const punkte = (page: Page) => page.locator('dl div', { hasText: 'Punkte' }).locator('dd');

test('Anmelden: falsches Kennwort', async ({ page }) => {
  await page.goto('/anmelden');
  await page.getByLabel('Name').fill(`niemand-${Date.now()}`);
  await page.getByLabel('Kennwort').fill('falsch');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('alert')).toHaveText('Name oder Kennwort stimmt nicht.');
});

test('Eintragen mit Eingabetaste, Überschriften, Erfolg und Rückgängig', async ({ page }) => {
  test.setTimeout(90_000);
  await anmelden(page);
  await page.goto('/eintragen');
  await expect(feld(page)).toBeFocused();
  await expect(gesehen(page)).toBeDisabled();
  await feld(page).pressSequentially('qlb');
  await expect(gesehen(page)).toHaveText('QLB gesehen');
  await feld(page).press('Enter');
  await expect(titel(page)).toHaveText('Neu in der Sammlung!');
  await expect(titel(page)).toBeFocused();
  await expect(page.getByText('Quedlinburg, Sachsen-Anhalt', { exact: true })).toBeVisible();
  await expect(page.getByText('+10 Punkte', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Erster Fund' })).toHaveAttribute('href', '/erfolge');
  await expect(page.locator('[aria-live="polite"]')).toContainText('Neu in der Sammlung! QLB');

  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(titel(page)).toHaveText('Was siehst du?');
  await expect(feld(page)).toBeFocused();
  await page.goto('/mehr');
  await expect(punkte(page)).toHaveText('0');
  await expect(zeilen(page)).toHaveCount(0);

  await page.goto('/eintragen');
  await eintragen(page, 'HH');
  await expect(page.getByText('Hamburg', { exact: true })).toBeVisible();
  // der Erfolg wurde auf diesem Gerät schon gezeigt
  await expect(page.getByRole('link', { name: 'Erster Fund' })).toHaveCount(0);
  await naechstes(page);
  await expect(feld(page)).toBeFocused();
  await eintragen(page, 'HH');
  await expect(titel(page)).toHaveText('Schon wieder Hamburg!');
  await expect(page.getByText('Heute schon gezählt', { exact: true })).toBeVisible();
  for (let n = 3; n <= 25; n++) {
    await naechstes(page);
    await eintragen(page, 'HH');
    if (n === 5) await expect(titel(page)).toHaveText('Silber für Hamburg!');
  }
  await expect(titel(page)).toHaveText('Gold für Hamburg!');
});

test('Doppeltippen erzeugt eine Sichtung', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  await feld(page).fill('F');
  await gesehen(page).dblclick();
  await expect(titel(page)).toHaveText('Neu in der Sammlung!');
  await page.goto('/mehr');
  await expect(zeilen(page)).toHaveCount(1);
});

test('Umlaute, Einfügen, Autokorrektur und unbekannte Kürzel', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  await feld(page).fill(' gö-12 ');
  await expect(feld(page)).toHaveValue('GÖ');
  await expect(gesehen(page)).toHaveText('GÖ gesehen');
  await feld(page).fill('mü'); // zerlegtes ü, wie es beim Einfügen vorkommt
  await expect(feld(page)).toHaveValue('MÜ');
  await feld(page).fill('');

  // Tastatur, die das Wort erst sammelt und dann ersetzt
  const cdp = await page.context().newCDPSession(page);
  for (const text of ['q', 'ql', 'qlb']) await cdp.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  await cdp.send('Input.insertText', { text: 'qlb' });
  await expect(feld(page)).toHaveValue(/^qlb$/i);
  await expect(gesehen(page)).toHaveText('QLB gesehen');

  await feld(page).fill('XQ');
  await expect(page.getByText('Dieses Kennzeichen gibt es nicht.')).toBeVisible();
  await expect(gesehen(page)).toBeDisabled();
});

test('Häufige Kürzel erst ab vier, nach Zähler und Aktualität', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  for (const code of ['F', 'F', 'MS', 'WI']) {
    await eintragen(page, code);
    await naechstes(page);
  }
  await expect(page.getByRole('heading', { name: /Oft gesehen/ })).toHaveCount(0);
  await eintragen(page, 'HH');
  await naechstes(page);
  const kacheln = page.getByRole('button', { name: /noch einmal zählen/ });
  await expect(kacheln).toHaveText([/^\s*F\s*2×/, /^\s*HH\s*1×/, /^\s*WI\s*1×/, /^\s*MS\s*1×/]);
  await kacheln.first().click();
  await expect(titel(page)).toHaveText('Schon wieder Frankfurt am Main!');
});

for (const groesse of [{ width: 360, height: 640 }, { width: 340, height: 660 }, { width: 375, height: 553 }]) {
  test(`Eingabe, Vorschläge und Knopf bleiben über der Tastatur (${groesse.width} × ${groesse.height})`, async ({ page }) => {
    await anmelden(page);
    await page.goto('/eintragen');
    await page.setViewportSize(groesse);
    await feld(page).fill('M');
    const oben = (await page.getByRole('group', { name: 'Tastatur' }).boundingBox())!.y;
    for (const l of [feld(page), page.locator('button.vorschlag').last(), gesehen(page), page.getByRole('link', { name: 'Schließen' })]) {
      const r = (await l.boundingBox())!;
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.y + r.height).toBeLessThanOrEqual(oben);
    }
    await page.screenshot({ path: `test-results/ap06/tastatur-${groesse.width}.png` });
  });
}

test('Fundort: an, weglassen, gespeichert, alle löschen', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(GUETERSLOH);
  await anmelden(page);
  await page.goto('/eintragen');
  await feld(page).fill('M');
  const vorher = await gesehen(page).boundingBox();
  await page.goto('/mehr');
  const schalter = page.getByRole('switch', { name: 'Fundort merken' });
  await schalter.click();
  await expect(schalter).toHaveAttribute('aria-checked', 'true');

  await page.goto('/eintragen');
  const pille = page.getByRole('button', { name: /Ort: Kreis Gütersloh/ });
  await expect(pille).toBeVisible();
  await feld(page).fill('M');
  expect(await gesehen(page).boundingBox()).toEqual(vorher);
  await pille.click();
  await expect(page.getByRole('button', { name: /Ohne Ort/ })).toBeVisible();
  expect(await gesehen(page).boundingBox()).toEqual(vorher);
  await eintragen(page, 'F');
  await naechstes(page);
  await page.getByRole('button', { name: /Ohne Ort/ }).click();
  await expect(pille).toBeVisible();
  await eintragen(page, 'MS');

  await page.goto('/mehr');
  await expect(zeilen(page).filter({ hasText: 'Kreis Gütersloh' })).toHaveCount(1);
  const loeschen = page.getByRole('button', { name: 'Alle Fundorte löschen' });
  page.once('dialog', (d) => void d.accept());
  await loeschen.click();
  await expect(loeschen).toHaveCount(0);
  await expect(zeilen(page).filter({ hasText: 'Gütersloh' })).toHaveCount(0);
  await schalter.click();
  await expect(schalter).toHaveAttribute('aria-checked', 'false');
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: /Ort/ })).toHaveCount(0);
});

test('Fundort verweigert: Schalter springt zurück, Feld erklärt es', async ({ page }) => {
  await anmelden(page);
  await page.goto('/mehr');
  const schalter = page.getByRole('switch', { name: 'Fundort merken' });
  await schalter.click();
  await expect(page.getByRole('alert')).toContainText('nicht erlaubt');
  await expect(schalter).toHaveAttribute('aria-checked', 'false');
  // früher eingeschaltet, Berechtigung inzwischen entzogen
  await page.evaluate(() => localStorage.setItem('fundort', 'an'));
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: 'Ort nicht erlaubt' })).toBeDisabled();
});

test('Fundort ohne Signal: „gesehen“ wartet nicht', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await anmelden(page);
  await page.evaluate(() => localStorage.setItem('fundort', 'an'));
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: 'Ort wird gesucht' })).toBeVisible();
  await eintragen(page, 'F');
});

test('Löschen mit Frist, Sicherung und Abmelden mit wartenden Einträgen', async ({ page }) => {
  test.setTimeout(90_000);
  await anmelden(page);
  await page.goto('/eintragen');
  for (const code of ['F', 'MS', 'WI']) {
    await eintragen(page, code);
    await naechstes(page);
  }
  await page.goto('/mehr');
  await page.getByRole('button', { name: 'Löschen WI' }).click();
  await page.getByRole('button', { name: /Rückgängig/ }).click();
  await expect(zeilen(page)).toHaveCount(3);
  await page.getByRole('button', { name: 'Löschen WI' }).click();
  await expect(zeilen(page)).toHaveCount(3);
  await expect(zeilen(page)).toHaveCount(2, { timeout: 8_000 });

  const [datei] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Sicherung laden' }).click()]);
  const sicherung = JSON.parse(readFileSync(await datei.path(), 'utf8')) as { sichtungen: { code: string; geloescht?: number }[] };
  expect(sicherung.sichtungen.filter((s) => !s.geloescht).map((s) => s.code).sort()).toEqual(['F', 'MS']);
  await expect(page.locator('dt', { hasText: /übertragen$|Wartet auf Netz/ })).toHaveCount(0);

  await page.route('**/api/**', (r) => r.abort());
  await page.goto('/eintragen');
  await eintragen(page, 'HH');
  await page.goto('/mehr');
  await expect(page.locator('dl')).toContainText('1 Sichtung');
  let frage = '';
  page.once('dialog', (d) => {
    frage = d.message();
    void d.dismiss();
  });
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect.poll(() => frage).toBe('1 Eintrag ist noch nicht übertragen und geht verloren.');
  await expect(page).toHaveURL(/\/mehr$/);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page).toHaveURL(/\/anmelden$/);
});

test('„Nochmal gesehen“ im Steckbrief trägt einmal ein und zeigt den Treffer', async ({ page }) => {
  await anmelden(page);
  await page.goto('/steckbrief?k=F');
  await page.getByRole('button', { name: /^(Nochmal g|G)esehen$/ }).click();
  await expect(titel(page)).toHaveText('Neu in der Sammlung!');
  await page.reload();
  await expect(titel(page)).toHaveText('Was siehst du?');
  await page.goto('/mehr');
  await expect(zeilen(page)).toHaveCount(1);
});
