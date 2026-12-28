// Neue Version und „Zum Home-Bildschirm“, siehe docs/07-offline-pwa.md.
// Die Seite lädt nie von selbst neu: erst „Laden“ schickt `AKTUALISIEREN` an den wartenden Service Worker.

/** `ios`: nur Anleitung möglich, `knopf`: der Browser bietet die Installation an */
export type Installationsweg = 'ios' | 'knopf' | null;
export type Installation = { neueVersion: boolean; weg: Installationsweg };

/** Erst nach so vielen Einträgen erscheint der Hinweis. */
export const HINWEIS_AB = 3;
const HINWEIS_SCHLUESSEL = 'installationshinweis';
const PRUEFABSTAND_MS = 60 * 60_000;

type Angebot = Event & { prompt: () => Promise<unknown> };

let stand: Installation = { neueVersion: false, weg: null };
let melden: (neu: Installation) => void = () => {};
let angebot: Angebot | null = null;
let anmeldung: ServiceWorkerRegistration | null = null;
let selbstGeladen = false;

function setzen(neu: Partial<Installation>): void {
  stand = { ...stand, ...neu };
  melden(stand);
}

const geschlossen = () => localStorage.getItem(HINWEIS_SCHLUESSEL) === 'weg';

function installiert(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

function istIos(): boolean {
  // iPadOS gibt sich als Mac aus, hat aber einen Berührungsbildschirm.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** Beobachtet Service Worker und Installationsangebot. Gibt das Abmelden zurück. */
export function installationBeobachten(beiAenderung: (neu: Installation) => void): () => void {
  melden = beiAenderung;
  const ende = new AbortController();
  const { signal } = ende;

  if (!geschlossen() && !installiert()) setzen({ weg: istIos() ? 'ios' : null });
  else setzen({});

  window.addEventListener(
    'beforeinstallprompt',
    (e) => {
      // Der Browser soll nicht selbst fragen, sondern erst der Hinweis nach dem dritten Eintrag.
      e.preventDefault();
      angebot = e as Angebot;
      if (!geschlossen()) setzen({ weg: 'knopf' });
    },
    { signal }
  );
  window.addEventListener('appinstalled', hinweisSchliessen, { signal });

  if ('serviceWorker' in navigator) void serviceWorkerBeobachten(signal);
  return () => {
    ende.abort();
    melden = () => {};
  };
}

async function serviceWorkerBeobachten(signal: AbortSignal): Promise<void> {
  const sw = navigator.serviceWorker;
  // Beim allerersten Besuch übernimmt der Service Worker die Seite, das ist keine neue Version.
  let gesteuert = sw.controller !== null;
  sw.addEventListener(
    'controllerchange',
    () => {
      if (selbstGeladen) location.reload();
      // Ein anderer Tab hat aktualisiert: nur anbieten, nicht neu laden.
      else if (gesteuert) setzen({ neueVersion: true });
      gesteuert = true;
    },
    { signal }
  );

  const reg = await sw.ready;
  if (signal.aborted) return;
  anmeldung = reg;

  const verfolgen = (neu: ServiceWorker | null) => {
    if (!neu) return;
    const pruefen = () => {
      // Ohne bisher aktiven Service Worker ist es die Erstinstallation.
      if (neu.state === 'installed' && reg.active && reg.active !== neu) setzen({ neueVersion: true });
    };
    neu.addEventListener('statechange', pruefen, { signal });
    pruefen();
  };
  reg.addEventListener('updatefound', () => verfolgen(reg.installing), { signal });
  verfolgen(reg.installing);
  verfolgen(reg.waiting);

  let geprueft = -Infinity;
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState !== 'visible' || Date.now() - geprueft < PRUEFABSTAND_MS) return;
      geprueft = Date.now();
      // Ohne Netz scheitert das, dann eben beim nächsten Mal.
      reg.update().catch(() => {
        geprueft = -Infinity;
      });
    },
    { signal }
  );
}

/** Knopf „Laden“ */
export function neueVersionLaden(): void {
  const wartend = anmeldung?.waiting;
  if (!wartend) return location.reload();
  selbstGeladen = true;
  wartend.postMessage('AKTUALISIEREN');
}

/** Knopf „Hinzufügen“: Der Browser fragt selbst nach, das Angebot gilt nur einmal. */
export async function installieren(): Promise<void> {
  const jetzt = angebot;
  angebot = null;
  hinweisSchliessen();
  await jetzt?.prompt();
}

/** Bleibt auf diesem Gerät für immer weg. */
export function hinweisSchliessen(): void {
  localStorage.setItem(HINWEIS_SCHLUESSEL, 'weg');
  setzen({ weg: null });
}
