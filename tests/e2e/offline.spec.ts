import { expect, test, type Page } from '@playwright/test';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Abnahme AP-09. Die Tests zu Version und Menge brauchen den Build in build/ und starten eigene Server.
const HUELLEN = '/daten/kuerzel.json';

async function konto(page: Page) {
  await page.addInitScript(() => localStorage.setItem('konto', JSON.stringify({ id: 1, name: 'familie', heimat: '03404' })));
}

/** Wartet, bis der Service Worker alles gespeichert hat und die Seite steuert. */
async function bereit(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });
}

async function eintragen(page: Page, ...codes: string[]) {
  await page.goto('/eintragen');
  const feld = page.getByLabel('Kennzeichen, ein bis drei Buchstaben');
  for (const code of codes) {
    await feld.fill(code);
    await feld.press('Enter');
    await page.getByRole('button', { name: 'Nächstes' }).click();
  }
}

async function starten(ordner: string, port: number): Promise<ChildProcess> {
  const url = `http://localhost:${port}`;
  // Ein liegen gebliebener Server würde sonst unbemerkt statt des neuen geprüft.
  expect(await fetch(`${url}/api/health`).then(() => true, () => false), `Port ${port} ist belegt`).toBe(false);
  const kind = spawn('node', [join(ordner, 'build')], {
    env: { ...process.env, PORT: String(port), ORIGIN: url, DB_PFAD: resolve('var/offline.sqlite') },
    stdio: 'ignore'
  });
  await expect.poll(() => fetch(`${url}/api/health`).then((a) => a.ok, () => false)).toBe(true);
  return kind;
}

async function beenden(kind: ChildProcess | undefined) {
  if (!kind || kind.exitCode !== null || kind.signalCode !== null) return;
  const ende = new Promise((r) => kind.once('exit', r));
  kind.kill();
  await ende;
}

const ROUTEN: [string, (page: Page) => ReturnType<Page['getByRole']>][] = [
  ['/', (p) => p.getByRole('navigation', { name: 'Hauptnavigation' })],
  ['/anmelden', (p) => p.getByRole('button', { name: 'Anmelden' })],
  ['/eintragen', (p) => p.getByRole('heading', { name: 'Was siehst du?' })],
  ['/steckbrief?k=QLB', (p) => p.getByRole('heading', { name: 'Quedlinburg' })],
  ['/sammlung', (p) => p.getByRole('heading', { name: 'Sammlung' })],
  ['/erfolge', (p) => p.getByRole('heading', { name: 'Erfolge' })],
  ['/satzspiel?k=QLB', (p) => p.getByRole('heading', { name: 'Satzspiel' })],
  ['/mehr', (p) => p.getByRole('button', { name: 'Abmelden' })]
];

test('Kaltstart ohne Netz auf jeder Route', async ({ page, context }) => {
  await konto(page);
  await page.goto('/');
  await bereit(page);
  await page.close();
  await context.setOffline(true);
  for (const [pfad, merkmal] of ROUTEN) {
    // neue Seite: nichts aus dem Speicher der vorigen
    const neu = await context.newPage();
    const fehler: string[] = [];
    neu.on('pageerror', (e) => fehler.push(e.message));
    await konto(neu);
    await neu.goto(pfad);
    await expect(merkmal(neu), pfad).toBeVisible();
    expect(fehler, pfad).toEqual([]);
    await neu.close();
  }
  const offline = await context.newPage();
  await offline.goto('/');
  const anzahl = await offline.evaluate(async (p) => (await (await fetch(p)).json()).length, HUELLEN);
  expect(anzahl).toBeGreaterThan(700);
});

test('Erstes Laden überträgt unter 1,5 MB', async ({ browser }) => {
  const PORT = 4175;
  const server = await starten('.', PORT);
  // Zählt jedes Byte, das der Server wirklich schickt, auch an den Service Worker.
  let bytes = 0;
  const kodierungen = new Set<string>();
  const zaehler: Server = createServer((ein, aus) => {
    const weiter = request({ port: PORT, path: ein.url, method: ein.method, headers: ein.headers }, (a) => {
      aus.writeHead(a.statusCode!, a.headers);
      bytes += a.rawHeaders.join('  ').length;
      if (a.headers['content-encoding']) kodierungen.add(a.headers['content-encoding']);
      a.on('data', (stueck: Buffer) => (bytes += stueck.length));
      a.pipe(aus);
    });
    ein.pipe(weiter);
  });
  await new Promise<void>((r) => zaehler.listen(4176, r));
  const context = await browser.newContext({ baseURL: 'http://localhost:4176' });
  try {
    const page = await context.newPage();
    await konto(page);
    await page.goto('/');
    await bereit(page);
    // Fertig, wenn zwei Sekunden lang nichts mehr kommt.
    let zuvor = -1;
    await expect.poll(() => zuvor === (zuvor = bytes), { intervals: [2_000] }).toBe(true);
    console.log(`Erstes Laden: ${(bytes / 1024).toFixed(0)} KiB, ${[...kodierungen].join(', ')}`);
    expect(kodierungen.size).toBeGreaterThan(0);
    expect(bytes).toBeGreaterThan(100_000);
    expect(bytes).toBeLessThan(1_500_000);
  } finally {
    await context.close();
    zaehler.closeAllConnections();
    zaehler.close();
    await beenden(server);
  }
});

const geraetestand = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((gut, schlecht) => {
      const a = indexedDB.open('kennzeichen-1');
      a.onsuccess = () => gut(a.result);
      a.onerror = () => schlecht(a.error);
    });
    const alles: Record<string, unknown[]> = {};
    for (const name of db.objectStoreNames) {
      alles[name] = await new Promise((gut) => {
        const a = db.transaction(name).objectStore(name).getAll();
        a.onsuccess = () => gut(a.result);
      });
    }
    db.close();
    return { version: db.version, alles };
  });
const cacheNamen = (page: Page) => page.evaluate(() => caches.keys());

test('Neue Version: Hinweis, „Laden“, alte Caches weg, Daten unverändert', async ({ browser }) => {
  test.setTimeout(180_000);
  // Zweite Version wirklich neu bauen, neben der ersten, damit der laufende Server unberührt bleibt.
  const zwei = mkdtempSync(join(tmpdir(), 'kennzeichen-v2-'));
  for (const teil of ['src', 'static', 'vite.config.ts', 'tsconfig.json', 'package.json']) cpSync(teil, join(zwei, teil), { recursive: true });
  symlinkSync(resolve('node_modules'), join(zwei, 'node_modules'));
  execFileSync('node', [resolve('node_modules/vite/bin/vite.js'), 'build'], { cwd: zwei, stdio: 'pipe' });
  mkdirSync('var', { recursive: true });

  const PORT = 4174;
  let server: ChildProcess | undefined = await starten('.', PORT);
  const context = await browser.newContext({ baseURL: `http://localhost:${PORT}` });
  try {
    const page = await context.newPage();
    await konto(page);
    await page.goto('/');
    await bereit(page);
    const hinweis = page.getByText('Neue Version', { exact: true });
    await expect(hinweis).toHaveCount(0);
    await eintragen(page, 'F', 'MS');
    await page.goto('/sammlung');
    const alt = await cacheNamen(page);
    expect(alt).toHaveLength(1);
    const vorher = await geraetestand(page);
    expect(vorher.alles['sichtungen']).toHaveLength(2);

    await beenden(server);
    server = await starten(zwei, PORT);
    // Sichtbarwerden prüft auf eine neue Version.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await expect(hinweis).toBeVisible({ timeout: 20_000 });
    // Nie von selbst: Die alte Version bleibt, bis jemand „Laden“ antippt.
    await page.evaluate(() => Object.assign(window, { nochDa: true }));
    expect(await cacheNamen(page)).toHaveLength(2);
    await page.screenshot({ path: 'test-results/ap09/neue-version.png' });

    await page.getByRole('button', { name: 'Laden' }).click();
    await page.waitForFunction(() => !('nochDa' in window));
    await expect(page.getByRole('heading', { name: 'Sammlung' })).toBeVisible();
    await expect.poll(() => cacheNamen(page)).toHaveLength(1);
    expect(await cacheNamen(page)).not.toEqual(alt);
    await expect(hinweis).toHaveCount(0);
    expect(await geraetestand(page)).toEqual(vorher);
  } finally {
    await context.close();
    await beenden(server);
    rmSync(zwei, { recursive: true, force: true });
  }
});

const HINWEIS = /^Zum Home-Bildschirm/;
const schliessen = (page: Page) => page.getByRole('button', { name: 'Hinweis schließen' });

test.describe('Installationshinweis auf iOS', () => {
  test.use({
    serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
  });

  test('erscheint nach dem dritten Eintrag und bleibt nach dem Schließen weg', async ({ page }) => {
    await konto(page);
    await eintragen(page, 'F', 'MS');
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
    await eintragen(page, 'HH');
    // nicht über der Eingabe
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
    await page.getByRole('link', { name: 'Schließen' }).click();
    await expect(page.getByText(HINWEIS)).toContainText('Teilen');
    await expect(page.getByRole('button', { name: 'Hinzufügen' })).toHaveCount(0);
    for (const breite of [390, 1280]) {
      await page.setViewportSize({ width: breite, height: breite === 390 ? 844 : 800 });
      await page.screenshot({ path: `test-results/ap09/hinweis-ios-${breite}.png` });
      // Hinweis verdeckt weder die letzte Sichtung noch den Plus-Knopf
      const h = (await schliessen(page).boundingBox())!;
      const karte = (await page.locator('a.zuletzt').boundingBox())!;
      const plus = (await page.getByRole('link', { name: 'Kennzeichen eintragen' }).boundingBox())!;
      expect(karte.y + karte.height).toBeLessThanOrEqual(h.y);
      expect(h.y + h.height).toBeLessThanOrEqual(plus.y);
    }
    await schliessen(page).click();
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('navigation')).toBeVisible();
    await eintragen(page, 'WI');
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
  });
});

test.describe('Installationshinweis auf Android', () => {
  test.use({ serviceWorkers: 'block' });

  test('„Hinzufügen“ ruft das Angebot des Browsers auf, danach ist der Hinweis weg', async ({ page }) => {
    await konto(page);
    await eintragen(page, 'F', 'MS', 'HH');
    const anbieten = () =>
      page.evaluate(() => {
        const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
          prompt: async () => void Object.assign(window, { gefragt: true })
        });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      });
    await page.goto('/');
    await expect(page.getByRole('navigation')).toBeVisible();
    // ohne Angebot des Browsers kein Hinweis
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
    expect(await anbieten()).toBe(true);
    await expect(page.getByText(HINWEIS)).toBeVisible();
    await page.screenshot({ path: 'test-results/ap09/hinweis-android.png' });
    await page.getByRole('button', { name: 'Hinzufügen' }).click();
    expect(await page.evaluate(() => 'gefragt' in window)).toBe(true);
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('navigation')).toBeVisible();
    await anbieten();
    await expect(page.getByText(HINWEIS)).toHaveCount(0);
  });
});

test.describe('Sicherheitsabstände mit Aussparung', () => {
  test.use({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  const OBEN = 59;
  const UNTEN = 34;

  async function aussparung(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: OBEN, bottom: UNTEN } } as never);
  }

  /** Oberste und, ganz nach unten gescrollt, unterste Kante aller Bedienelemente und Texte */
  async function pruefen(page: Page, name: string) {
    const kanten = () =>
      page.evaluate(() => {
        const r = [...document.querySelectorAll('h1, h2, p, a, button, input, label, dt, dd, li')]
          .filter((e) => !e.closest('dialog:not([open]), .nur-vorlesen') && !e.classList.contains('nur-vorlesen'))
          .map((e) => e.getBoundingClientRect())
          .filter((b) => b.width > 1 && b.height > 1);
        return { oben: Math.min(...r.map((b) => b.top)), unten: Math.max(...r.map((b) => b.bottom)), hoehe: innerHeight };
      });
    await page.screenshot({ path: `test-results/ap09/aussparung-${name}.png` });
    expect((await kanten()).oben, `${name} oben`).toBeGreaterThanOrEqual(OBEN);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    // Die Sammlung baut Reihen erst beim Scrollen auf, deshalb warten, bis die Kante steht.
    await expect
      .poll(async () => {
        await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
        const k = await kanten();
        return k.hoehe - k.unten;
      }, { message: `${name} unten` })
      .toBeGreaterThanOrEqual(UNTEN);
  }

  test('jede Route und der Treffer halten Abstand', async ({ page }) => {
    await konto(page);
    await aussparung(page);
    await eintragen(page, 'F', 'MS', 'HH');
    for (const [pfad, merkmal] of ROUTEN) {
      await page.goto(pfad);
      await expect(merkmal(page)).toBeVisible();
      await pruefen(page, pfad.split('?')[0]!.slice(1) || 'karte');
    }
    await page.goto('/eintragen');
    await page.getByLabel('Kennzeichen, ein bis drei Buchstaben').fill('F');
    await page.getByLabel('Kennzeichen, ein bis drei Buchstaben').press('Enter');
    await expect(page.getByRole('button', { name: 'Nächstes' })).toBeVisible();
    await pruefen(page, 'treffer');
  });
});
