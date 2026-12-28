import { version } from '$app/env';
import { assets, immutable, prerendered } from '$app/manifest';
import { resolve } from '$app/paths';
import { self } from '$app/service-worker';

const CACHE = `kennzeichen-${version}`;
const DATEIEN = [...immutable, ...assets, ...prerendered].map((e) => resolve(e.path as never) as string);
const bekannt = new Set(DATEIEN);

// Dateien mit Prüfsumme im Namen kommen aus dem HTTP-Cache und werden nicht doppelt übertragen. Alle anderen
// fragen beim Server nach, sonst landete beim Aktualisieren eine alte Hülle im neuen Cache.
const unveraenderlich = new Set(immutable.map((e) => resolve(e.path as never) as string));
const ANFRAGEN = DATEIEN.map((pfad) => new Request(pfad, { cache: unveraenderlich.has(pfad) ? 'default' : 'no-cache' }));

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ANFRAGEN)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('kennzeichen-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Die Seite schickt diese Nachricht, wenn "Neue Version laden" angetippt wurde.
self.addEventListener('message', (event) => {
  if (event.data === 'AKTUALISIEREN') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const pfad = url.pathname.length > 1 ? url.pathname.replace(/\/$/, '') : url.pathname;
  // Suchparameter ignorieren: /steckbrief?k=QLB nutzt dieselbe Hülle wie /steckbrief
  if (bekannt.has(pfad)) event.respondWith(caches.open(CACHE).then(async (c) => (await c.match(pfad)) ?? fetch(event.request)));
});
