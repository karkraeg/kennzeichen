import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';

test.use({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
test.skip(!!process.env.BASIS_URL, 'legt ein Konto in der lokalen Testdatenbank an');

test('Einladen, mitmachen und wieder abmelden', async ({ page, browser }) => {
  const name = `gast${Date.now()}`;
  execFileSync('node', ['scripts/konto.mjs', 'anlegen', name], { env: { ...process.env, DB_PFAD: 'var/e2e.sqlite', KENNWORT: 'richtig-richtig' } });
  await page.goto('/anmelden');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Kennwort').fill('richtig-richtig');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await page.goto('/mehr');
  const antwort = page.waitForResponse('**/api/einladung');
  await page.getByRole('button', { name: 'Einladen' }).click();
  const { token } = await (await antwort).json();
  await expect(page.getByRole('img', { name: 'QR-Code mit der Einladung' })).toBeVisible();

  const gast = await (await browser.newContext({ baseURL: 'http://localhost:4173', serviceWorkers: 'block' })).newPage();
  await gast.goto(`/einladung#${token}`);
  await gast.getByRole('button', { name: 'Mitmachen' }).click();
  await expect(gast).toHaveURL(/\/$/, { timeout: 30_000 });
  expect((await gast.request.get('/api/ich')).status()).toBe(200);

  page.on('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Andere Handys entfernen' }).click();
  await expect(page.getByText('1 Handy entfernt.')).toBeVisible();
  expect((await gast.request.get('/api/ich')).status()).toBe(401);
});
