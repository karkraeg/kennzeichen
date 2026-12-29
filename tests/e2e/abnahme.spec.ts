import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';

// Abnahme AP-10: A1 bis A16 aus docs/10-tests-abnahme.md gegen den Build, mit echtem Server und eigenen Konten.
// A11 (neue Version) steht in offline.spec.ts, weil dafür zweimal gebaut wird.
// DB_PFAD muss die Datenbank des geprüften Servers sein.
test.use({ viewport: { width: 390, height: 844 } });
test.setTimeout(90_000);

const DB_PFAD = process.env.DB_PFAD ?? (process.env.BASIS_URL ? 'var/abnahme.sqlite' : 'var/e2e.sqlite');
const KENNWORT = 'abnahme-kennwort-10';
const GUETERSLOH = { latitude: 51.906, longitude: 8.379 };
const BILDER = 'test-results/abnahme';

let nr = 0;
function konto() {
  const name = `ap10-${Date.now()}-${nr++}`;
  execFileSync('node', ['scripts/konto.mjs', 'anlegen', name], { env: { ...process.env, DB_PFAD, KENNWORT } });
  return name;
}
async function anmelden(page: Page, name = konto()) {
  await page.goto('/anmelden');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Kennwort').fill(KENNWORT);
  await page.getByLabel('Kennwort').press('Enter');
  await expect(page.getByRole('navigation', { name: 'Hauptnavigation' })).toBeVisible();
  return name;
}
/** Wartet, bis der Service Worker alles gespeichert hat und die Seite steuert. */
async function bereit(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
}

const feld = (page: Page) => page.getByLabel('Kennzeichen, ein bis drei Buchstaben');
const titel = (page: Page) => page.getByRole('heading', { level: 1 });
const gesehen = (page: Page) => page.getByRole('button', { name: /gesehen$|Kennzeichen fehlt noch/ });
const naechstes = (page: Page) => page.getByRole('button', { name: 'Nächstes' });
async function eintragen(page: Page, ...codes: string[]) {
  if (!new URL(page.url()).pathname.startsWith('/eintragen')) await page.goto('/eintragen');
  for (const code of codes) {
    await feld(page).fill(code);
    await feld(page).press('Enter');
    await naechstes(page).click();
  }
}

type Sichtung = { code: string; ort: string | null; geloescht: 0 | 1 };
const serverstand = async (context: BrowserContext) =>
  ((await (await context.request.get('/api/export')).json()) as { sichtungen: Sichtung[] }).sichtungen;
const codes = (s: Sichtung[]) => s.filter((x) => !x.geloescht).map((x) => x.code).sort();

/** Auslöser „App wird sichtbar“: liest neu und überträgt. */
const abgleichen = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));
const wartet = (page: Page) => page.locator('dt', { hasText: /Wartet auf Netz|Noch zu übertragen/ });

async function zweitgeraet(browser: Browser, name: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await anmelden(page, name);
  await bereit(page);
  return { context, page };
}

test('A1: QLB eintragen ist neu, +10 Punkte, 1 von 717 und Quedlinburg gelb', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  await feld(page).fill('QLB');
  await feld(page).press('Enter');
  await expect(titel(page)).toHaveText('Neu in der Sammlung!');
  await expect(page.getByText('+10 Punkte', { exact: true })).toBeVisible();
  await page.goto('/');
  await expect(titel(page)).toHaveText(/^1 von 717 Kennzeichen$/);
  const altkreise = await page.evaluate(async () => (await (await fetch('/daten/karte.json')).json()).altkreise);
  const flaeche = page.locator('.karte g.neu path');
  await expect(flaeche).toHaveAttribute('d', altkreise.Quedlinburg);
  await expect(flaeche).toHaveCSS('fill', 'rgb(255, 210, 31)');
});

test('A2: beim fünften Mal „Silber für Quedlinburg!“', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  for (let n = 1; n <= 5; n++) {
    await feld(page).fill('QLB');
    await feld(page).press('Enter');
    await expect(titel(page)).toHaveText(n === 1 ? 'Neu in der Sammlung!' : n === 5 ? 'Silber für Quedlinburg!' : 'Schon wieder Quedlinburg!');
    await naechstes(page).click();
  }
});

test('A3: offline eintragen, schließen, offline öffnen, dann genau einmal beim Server', async ({ page, context }) => {
  await anmelden(page);
  await bereit(page);
  await context.setOffline(true);
  const erste = await context.newPage();
  await page.close();
  await eintragen(erste, 'F', 'MS', 'WI');
  await erste.close();
  const zweite = await context.newPage();
  await zweite.goto('/mehr');
  await expect(zweite.getByRole('listitem')).toHaveCount(3);
  await expect(zweite.getByText('Wartet auf Netz')).toBeVisible();
  await context.setOffline(false);
  await expect(wartet(zweite)).toHaveCount(0, { timeout: 20_000 });
  expect(codes(await serverstand(context))).toEqual(['F', 'MS', 'WI']);
});

test('A4: zwei Geräte offline mit F, danach zeigen beide 2', async ({ page, context, browser }) => {
  const name = await anmelden(page);
  await bereit(page);
  const b = await zweitgeraet(browser, name);
  try {
    await context.setOffline(true);
    await b.context.setOffline(true);
    await eintragen(page, 'F');
    await eintragen(b.page, 'F');
    await page.goto('/mehr');
    await b.page.goto('/mehr');
    await context.setOffline(false);
    await expect(wartet(page)).toHaveCount(0, { timeout: 20_000 });
    await b.context.setOffline(false);
    await expect(wartet(b.page)).toHaveCount(0, { timeout: 20_000 });
    await abgleichen(page);
    for (const p of [page, b.page]) await expect(p.getByRole('listitem')).toHaveCount(2);
    for (const p of [page, b.page]) {
      await p.goto('/sammlung');
      await expect(p.getByRole('link', { name: /^F\s*2×/ })).toBeVisible();
    }
  } finally {
    await b.context.close();
  }
});

test('A5: Gerät A löscht, Gerät B übernimmt das', async ({ page, context, browser }) => {
  const name = await anmelden(page);
  await eintragen(page, 'MS');
  await expect.poll(async () => codes(await serverstand(context))).toEqual(['MS']);
  const b = await zweitgeraet(browser, name);
  try {
    await b.page.goto('/mehr');
    await expect(b.page.getByRole('listitem')).toHaveCount(1);
    await page.goto('/mehr');
    await page.getByRole('button', { name: 'Löschen MS' }).click();
    await expect(page.getByRole('listitem')).toHaveCount(0, { timeout: 10_000 });
    await expect.poll(async () => codes(await serverstand(context)), { timeout: 10_000 }).toEqual([]);
    await abgleichen(b.page);
    await expect(b.page.getByRole('listitem')).toHaveCount(0);
  } finally {
    await b.context.close();
  }
});

test('A6: Sitzung gelöscht: Hinweis, nach der Anmeldung wird übertragen', async ({ page, context }) => {
  const name = await anmelden(page);
  await bereit(page);
  const db = new Database(DB_PFAD);
  expect(db.prepare('DELETE FROM sitzung WHERE konto_id = (SELECT id FROM konto WHERE name = ?)').run(name).changes).toBeGreaterThan(0);
  db.close();
  await context.setOffline(true);
  await eintragen(page, 'HH');
  await context.setOffline(false);
  await page.goto('/');
  const hinweis = page.getByRole('link', { name: 'Neu anmelden, damit nichts verloren geht' });
  await expect(hinweis).toBeVisible({ timeout: 20_000 });
  await hinweis.click();
  await anmelden(page, name);
  await expect.poll(async () => codes(await serverstand(context)), { timeout: 20_000 }).toEqual(['HH']);
  await expect(hinweis).toHaveCount(0);
});

test.describe('ohne Service Worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('A7: verlorene Antwort erzeugt keine Dubletten', async ({ page, context }) => {
    await anmelden(page);
    let verloren = 0;
    await page.route('**/api/sync', async (r) => {
      if (!r.request().postData()?.includes('"KS"')) return r.continue();
      await r.fetch();
      verloren++;
      await r.abort('connectionreset');
    });
    await eintragen(page, 'KS');
    await expect.poll(() => verloren, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.goto('/mehr');
    await expect(wartet(page)).toHaveCount(1);
    await page.unroute('**/api/sync');
    await abgleichen(page);
    await expect(wartet(page)).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByRole('listitem')).toHaveCount(1);
    expect(codes(await serverstand(context))).toEqual(['KS']);
  });

  test('A14: Fundort aus: keine Standortabfrage, ort null, ortung.json ungenutzt', async ({ page, context }) => {
    await page.addInitScript(() => {
      for (const n of ['watchPosition', 'getCurrentPosition'] as const) {
        Geolocation.prototype[n] = function () {
          sessionStorage.setItem('abgefragt', n);
          return 0 as never;
        };
      }
    });
    const ortung: string[] = [];
    page.on('request', (a) => void (a.url().endsWith('/ortung.json') && ortung.push(a.url())));
    await anmelden(page);
    await eintragen(page, 'F', 'MS');
    await page.goto('/mehr');
    await expect.poll(async () => (await serverstand(context)).map((s) => s.ort), { timeout: 15_000 }).toEqual([null, null]);
    expect(await page.evaluate(() => sessionStorage.getItem('abgefragt'))).toBeNull();
    expect(ortung).toEqual([]);
  });
});

async function fundortAn(page: Page) {
  await page.goto('/mehr');
  const schalter = page.getByRole('switch', { name: 'Fundort merken' });
  await schalter.click();
  await expect(schalter).toHaveAttribute('aria-checked', 'true');
}

test('A15: Position Gütersloh ergibt 05754, auch offline', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(GUETERSLOH);
  await anmelden(page);
  await bereit(page);
  await fundortAn(page);
  await context.setOffline(true);
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: /Ort: Kreis Gütersloh/ })).toBeVisible();
  await eintragen(page, 'F');
  await context.setOffline(false);
  await expect.poll(async () => (await serverstand(context)).map((s) => s.ort), { timeout: 20_000 }).toEqual(['05754']);
});

test('A15: ohne Signal und bei Verweigerung sofort und ohne Ort', async ({ page, context }) => {
  await anmelden(page);
  // Berechtigung fehlt
  await page.evaluate(() => localStorage.setItem('fundort', 'an'));
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: 'Ort nicht erlaubt' })).toBeVisible();
  await eintragen(page, 'F');
  // erlaubt, aber es kommt keine Position
  await context.grantPermissions(['geolocation']);
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: 'Ort wird gesucht' })).toBeVisible();
  await feld(page).fill('MS');
  // In der Seite gemessen, sonst zählt die Laufzeit der Testwerkzeuge mit.
  const dauer = await page.evaluate(
    () =>
      new Promise<number>((fertig) => {
        const start = performance.now();
        new MutationObserver((_, o) => {
          if (![...document.querySelectorAll('button')].some((b) => b.textContent?.trim() === 'Nächstes')) return;
          o.disconnect();
          fertig(performance.now() - start);
        }).observe(document.body, { childList: true, subtree: true });
        document.querySelector('form')!.requestSubmit();
      })
  );
  console.log(`A15, Eintrag ohne Signal in ms: ${Math.round(dauer)}`);
  expect(dauer).toBeLessThan(1_000);
  await expect.poll(async () => (await serverstand(context)).map((s) => s.ort), { timeout: 15_000 }).toEqual([null, null]);
});

test('A16: Kreuz lässt den Ort weg; „Alle Fundorte löschen“ wirkt auf Server und zweitem Gerät', async ({ page, context, browser }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(GUETERSLOH);
  const name = await anmelden(page);
  await fundortAn(page);
  await page.goto('/eintragen');
  await expect(page.getByRole('button', { name: /Ort: Kreis Gütersloh/ })).toBeVisible();
  await eintragen(page, 'F');
  await page.getByRole('button', { name: /Ort: Kreis Gütersloh/ }).click();
  await eintragen(page, 'MS');
  await expect.poll(async () => (await serverstand(context)).map((s) => `${s.code}:${s.ort}`).sort(), { timeout: 15_000 }).toEqual(['F:05754', 'MS:null']);
  const b = await zweitgeraet(browser, name);
  try {
    await b.page.goto('/mehr');
    await expect(b.page.getByRole('listitem').filter({ hasText: 'Gütersloh' })).toHaveCount(1);
    await page.goto('/mehr');
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: 'Alle Fundorte löschen' }).click();
    await expect.poll(async () => (await serverstand(context)).map((s) => s.ort), { timeout: 15_000 }).toEqual([null, null]);
    await abgleichen(b.page);
    await expect(b.page.getByRole('listitem').filter({ hasText: 'Gütersloh' })).toHaveCount(0);
    await expect(b.page.getByRole('listitem')).toHaveCount(2);
  } finally {
    await b.context.close();
  }
});

test('A8: unbekanntes Kürzel „X“ bleibt gesperrt, mit Hinweis', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  await feld(page).fill('X');
  await expect(gesehen(page)).toBeDisabled();
  await expect(page.getByText('Dieses Kennzeichen gibt es nicht.')).toBeVisible();
  await feld(page).press('Enter');
  await expect(titel(page)).toHaveText('Was siehst du?');
});

test('A9: ÖHR und öhr finden Öhringen', async ({ page }) => {
  await anmelden(page);
  await page.goto('/eintragen');
  for (const eingabe of ['ÖHR', 'öhr']) {
    await feld(page).fill(eingabe);
    await expect(page.locator('button.vorschlag')).toContainText('Öhringen');
    await expect(gesehen(page)).toHaveText('ÖHR gesehen');
  }
  await page.goto('/sammlung');
  for (const eingabe of ['ÖHR', 'öhr']) {
    await page.getByRole('searchbox').fill(eingabe);
    await expect(page.locator('.raster a')).toHaveCount(1);
    await expect(page.locator('.raster a')).toHaveAttribute('href', /%C3%96HR$/);
  }
});

test('A10: falscher Anfangsbuchstabe lässt sich nicht behalten, der richtige schon', async ({ page }) => {
  await anmelden(page);
  await page.goto('/satzspiel');
  await page.getByRole('button', { name: 'Neues Schild' }).click();
  await page.getByLabel('Buchstaben vom Schild').fill('OS KA');
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  const woerter = page.getByRole('textbox', { name: /^Wort mit/ });
  const behalten = page.getByRole('button', { name: 'Satz behalten' });
  for (const [i, w] of ['Oma', 'sucht', 'viele', 'Ananas'].entries()) await woerter.nth(i).fill(w);
  await expect(behalten).toBeDisabled();
  await woerter.nth(3).press('Enter');
  await expect(page.getByRole('heading', { name: 'Schon gebaut' })).toHaveCount(0);
  await woerter.nth(2).fill('keine');
  await behalten.click();
  await expect(page.getByRole('listitem')).toContainText('Oma sucht keine Ananas');
});

async function schwereVerstoesse(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`);
}

test('A12: nur mit der Tastatur eintragen, Namen und Ansage für die Vorlesefunktion', async ({ page }) => {
  await anmelden(page);
  await page.goto('/');
  await expect(page.getByRole('img', { name: '0 von 717 Kennzeichen gesammelt' })).toBeVisible();
  const plus = page.getByRole('link', { name: 'Kennzeichen eintragen' });
  for (let i = 0; i < 12 && !(await plus.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(plus).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(feld(page)).toBeFocused();
  await page.keyboard.type('os');
  expect(await schwereVerstoesse(page)).toEqual([]);
  await page.keyboard.press('Enter');
  await expect(titel(page)).toBeFocused();
  await expect(page.locator('[aria-live="polite"]')).toContainText(/Neu in der Sammlung! OS, .*Punkte?\./);
  expect(await schwereVerstoesse(page)).toEqual([]);
  const weiter = naechstes(page);
  await page.waitForTimeout(700);
  for (let i = 0; i < 8 && !(await weiter.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(weiter).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(feld(page)).toBeFocused();
});

for (const groesse of [{ width: 360, height: 640 }, { width: 430, height: 932 }, { width: 390, height: 844 }]) {
  test(`A13 und Ansehen: ${groesse.width} × ${groesse.height}`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(groesse);
    await anmelden(page);
    const bild = async (name: string, ganz = false) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${BILDER}/${name}-${groesse.width}.png`, fullPage: ganz });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} quer`).toBeLessThanOrEqual(0);
    };
    await bild('karte-leer');
    await page.goto('/erfolge');
    await bild('erfolge-leer');
    await page.goto('/eintragen');
    await bild('eintragen-leer');
    await eintragen(page, 'F', 'F', 'F', 'F', 'F', 'HH', 'MS', 'ZW', 'GRI');
    await feld(page).fill('M');
    await bild('eintragen-mehrere');
    for (const l of [feld(page), gesehen(page)]) await expect(l).toBeInViewport({ ratio: 1 });
    await feld(page).fill('QLB');
    await feld(page).press('Enter');
    await expect(naechstes(page)).toBeVisible();
    await bild('treffer');
    await expect(naechstes(page)).toBeInViewport({ ratio: 1 });
    await page.goto('/');
    await expect(page.locator('.karte path[data-ags]')).toHaveCount(401);
    await bild('karte');
    for (const code of ['QLB', 'ZW', 'GRI', 'ROS', 'BF']) {
      await page.goto(`/steckbrief?k=${code}`);
      await expect(page.locator('.lage svg')).toBeVisible();
      await bild(`steckbrief-${code}`, true);
    }
    for (const [pfad, name] of [['/sammlung', 'sammlung'], ['/erfolge', 'erfolge'], ['/satzspiel?k=QLB', 'satzspiel'], ['/mehr', 'mehr']] as const) {
      await page.goto(pfad);
      await expect(titel(page)).toBeVisible();
      await bild(name);
      expect(await schwereVerstoesse(page), name).toEqual([]);
    }
    await page.context().clearCookies();
    await page.evaluate(() => localStorage.clear());
    await page.goto('/anmelden');
    await bild('anmelden');
    // Feld und Knopf bleiben über der eigenen Tastatur (A13)
    await anmelden(page);
    await page.goto('/eintragen');
    await expect(feld(page)).toBeFocused();
    await feld(page).fill('M');
    await bild('eintragen-tastatur');
    const oben = (await page.getByRole('group', { name: 'Tastatur' }).boundingBox())!.y;
    for (const l of [feld(page), gesehen(page)]) {
      await expect(l).toBeInViewport({ ratio: 1 });
      const r = (await l.boundingBox())!;
      expect(r.y + r.height).toBeLessThanOrEqual(oben);
    }
  });
}
