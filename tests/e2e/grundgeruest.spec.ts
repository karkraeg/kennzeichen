import { expect, test } from '@playwright/test';

test('Hülle und Daten funktionieren ohne Netz', async ({ page, context }) => {
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 1, name: 'familie', heimat: '03404' })));
  await page.goto('/');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload();
  await context.setOffline(true);
  await page.goto('/steckbrief?k=QLB');
  await expect(page.getByRole('heading', { name: 'Quedlinburg' })).toBeVisible();
  const n = await page.evaluate(async () => (await (await fetch('/daten/kuerzel.json')).json()).length);
  expect(n).toBeGreaterThan(700);
});
