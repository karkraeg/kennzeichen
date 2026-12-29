import { expect, test, type Page } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

async function oeffnen(page: Page) {
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 5, name: 'test', heimat: '03404' })));
}
const feld = (page: Page) => page.getByRole('textbox', { name: 'Kennzeichen, ein bis drei Buchstaben' });

test('Alle Erfolge stehen da', async ({ page }) => {
  await oeffnen(page);
  await page.goto('/erfolge');
  await expect(page.getByText('0 von 14 erreicht')).toBeVisible({ timeout: 30_000 });
  for (const name of ['Erster Fund', 'Alle Nachbarn', 'Küstenkind', 'Landesmeister', 'Stammgast']) await expect(page.getByText(name, { exact: true })).toBeVisible();
});

test('Karte lässt sich vergrößern und ziehen, Antippen geht weiter', async ({ page }) => {
  await oeffnen(page);
  await page.goto('/');
  const karte = page.getByRole('img', { name: /Kennzeichen gesammelt/ });
  await expect(karte).toBeVisible({ timeout: 30_000 });
  const ganz = (await karte.getAttribute('viewBox'))!;
  await page.getByRole('button', { name: 'Größer' }).click();
  await expect(karte).not.toHaveAttribute('viewBox', ganz);
  const vorher = (await karte.getAttribute('viewBox'))!;
  const box = (await karte.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 40, { steps: 5 });
  await page.mouse.up();
  await expect(karte).not.toHaveAttribute('viewBox', vorher);
  await expect(page).toHaveURL(/\/$/); // Ziehen öffnet keinen Steckbrief
  await page.mouse.click(x, y);
  await expect(page).toHaveURL(/steckbrief/);
  await page.goBack();
  await page.getByRole('button', { name: 'Größer' }).click();
  await page.getByRole('button', { name: 'Ganze Karte' }).click();
  await expect(karte).toHaveAttribute('viewBox', ganz);
});

test('Drei Spiele beim Eintragen: raten, Karte, Satz', async ({ page }) => {
  await oeffnen(page);
  await page.goto('/mehr');
  for (const name of ['Erst raten', 'Auf der Karte zeigen', 'Satz bilden']) await page.getByRole('switch', { name }).or(page.getByRole('button', { name })).click({ timeout: 30_000 });
  await page.goto('/eintragen');
  await feld(page).fill('OS');
  await expect(page.getByText('Osnabrück')).toHaveCount(0);
  await feld(page).press('Enter');

  await expect(page.getByRole('heading', { name: 'Woher kommt OS?' })).toBeVisible();
  await page.getByRole('button', { name: 'Osnabrück', exact: true }).click();
  await expect(page.getByText('Richtig!')).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();

  await expect(page.getByRole('heading', { name: 'Wo ist OS zu Hause?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hier ist es' })).toBeDisabled();
  await page.getByRole('img', { name: 'Deutschlandkarte' }).click({ position: { x: 90, y: 180 } });
  await page.getByRole('button', { name: 'Hier ist es' }).click();
  await expect(page.getByText(/Osnabrück, etwa \d+ km|Osnabrück\./)).toBeVisible();
  await page.getByRole('button', { name: 'Weiter' }).click();

  await page.getByRole('textbox', { name: 'Buchstaben nach OS' }).fill('k');
  await page.getByRole('button', { name: 'Satz bilden' }).click();
  for (const [b, wort] of [['O', 'Oma'], ['S', 'sucht'], ['K', 'Kekse']]) await page.getByRole('textbox', { name: `Wort mit ${b}` }).fill(wort!);
  await page.getByRole('button', { name: 'Satz behalten' }).click();

  await expect(page.getByRole('heading', { name: 'Neu in der Sammlung!' })).toBeVisible();
  await page.goto('/satzspiel');
  await expect(page.getByText('Oma sucht Kekse')).toBeVisible();
});

test('Überspringen führt zum Treffer', async ({ page }) => {
  await oeffnen(page);
  await page.addInitScript(() => localStorage.setItem('spiele', 'satz'));
  await page.goto('/eintragen');
  await feld(page).fill('OS');
  await feld(page).press('Enter');
  await page.getByRole('button', { name: 'Überspringen' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Neu in der Sammlung!' })).toBeVisible();
});

test('Sammlung lässt sich nach Punkten sortieren', async ({ page }) => {
  await oeffnen(page);
  await page.goto('/sammlung');
  const kacheln = page.locator('.raster a');
  const knopf = page.getByRole('button', { name: 'Nach Punkten' });
  await knopf.click({ timeout: 30_000 });
  await expect(knopf).toHaveAttribute('aria-pressed', 'true');
  const punkte = (await kacheln.locator('small').allTextContents()).map((t) => parseInt(t, 10));
  expect(punkte).toStrictEqual([...punkte].sort((a, b) => b - a));
  await knopf.click();
  await expect(page.getByText('Die häufigsten zuerst')).toBeVisible();
  const auf = (await kacheln.locator('small').allTextContents()).map((t) => parseInt(t, 10));
  expect(auf).toStrictEqual([...auf].sort((a, b) => a - b));
  await knopf.click();
  await expect(knopf).toHaveAttribute('aria-pressed', 'false');
});

test('Hilfe ist von „Mehr“ aus erreichbar', async ({ page }) => {
  await oeffnen(page);
  await page.goto('/mehr');
  await page.getByRole('link', { name: 'Kennzeichen erklärt' }).click({ timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'Besondere Arten' })).toBeVisible();
  await expect(page.getByText('Bundeswehr', { exact: true })).toBeVisible();
});
