import { expect, test } from '@playwright/test';
import { execFileSync } from 'node:child_process';

test.use({ viewport: { width: 390, height: 763 }, serviceWorkers: 'block' });
test.skip(!!process.env.BASIS_URL, 'legt ein Konto in der lokalen Testdatenbank an');

test('Eigene Tastatur: nur mögliche Buchstaben, löschen, eintragen', async ({ page }) => {
  const name = `tasten${Date.now()}`;
  execFileSync('node', ['scripts/konto.mjs', 'anlegen', name], { env: { ...process.env, DB_PFAD: 'var/e2e.sqlite', KENNWORT: 'richtig-richtig' } });
  await page.goto('/anmelden');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Kennwort').fill('richtig-richtig');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page).toHaveURL(/\/$/, { timeout: 30_000 });
  await page.getByRole('link', { name: 'Kennzeichen eintragen' }).click();

  const feld = page.getByRole('textbox', { name: /Kennzeichen/ });
  const tastatur = page.getByRole('group', { name: 'Tastatur' });
  const taste = (b: string) => tastatur.getByRole('button', { name: b, exact: true });
  await expect(feld).toHaveAttribute('inputmode', 'none');
  await expect(tastatur).toBeInViewport({ ratio: 1 });
  await expect(taste('Löschen')).toBeDisabled();

  await taste('O').click();
  await taste('S').click();
  await expect(feld).toHaveValue('OS');
  await expect(feld).toBeFocused();
  await expect(taste('L')).toBeEnabled();
  await expect(taste('A')).toBeDisabled();
  await taste('Löschen').click();
  await expect(feld).toHaveValue('O');
  await taste('S').click();
  await expect(tastatur).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'OS gesehen' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Neu in der Sammlung!');
});
