import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });

test('Punkte werden im Steckbrief und unter Mehr erklärt', async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 5, name: 'test', heimat: '03404' })));
  await page.goto('/steckbrief?k=QLB');
  await page.getByRole('button', { name: 'Warum 10 Punkte?' }).click({ timeout: 30_000 });
  await expect(page.getByText('Je seltener ein Kennzeichen')).toBeVisible();
  await page.goto('/mehr');
  await expect(page.getByRole('heading', { name: 'So gibt es Punkte' })).toBeVisible();
});

test('Raten: daneben, richtig, aufdecken, zufällig', async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 5, name: 'test', heimat: '03404' })));
  await page.goto('/satzspiel');
  await page.getByRole('navigation', { name: 'Spiele' }).getByRole('link', { name: 'Raten' }).click();
  await expect(page.getByRole('heading', { name: 'Ratespiel' })).toBeVisible({ timeout: 30_000 });

  const kennzeichen = page.getByRole('textbox', { name: 'Kennzeichen, ein bis drei Buchstaben' });
  await kennzeichen.fill('os');
  const ort = page.getByRole('textbox', { name: 'Wo gehört OS hin?' });
  await ort.fill('Oldenburg');
  await ort.press('Enter');
  await expect(page.getByText('Das ist es nicht. Noch ein Versuch?')).toBeVisible();
  await ort.fill('osnabrück');
  await ort.press('Enter');
  await expect(page.getByText('Richtig!')).toBeVisible();

  await page.getByRole('button', { name: 'Nächstes' }).click();
  await expect(kennzeichen).toBeFocused();
  await expect(kennzeichen).toHaveValue('');
  await kennzeichen.fill('QLB');
  await page.getByRole('button', { name: 'Aufdecken' }).click();
  await expect(page.getByRole('heading', { name: 'Quedlinburg' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Steckbrief' })).toHaveAttribute('href', '/steckbrief?k=QLB');

  await page.getByRole('button', { name: 'Zufällig' }).click();
  await expect(page.getByRole('button', { name: 'Aufdecken' })).toBeVisible();
  await expect(kennzeichen).not.toHaveValue('');
});
