/* Kwaly'Kolor — service worker
   Rend l'app installable (critère Chrome) et utilisable hors connexion. */
const VERSION = 'kwaly-kolor-v3';
const SHELL   = VERSION + '-shell';
const DRAWINGS= VERSION + '-dessins';

const CORE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './dessins/catalogue.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(SHELL)
      .then(c => Promise.allSettled(CORE.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* navigation : réseau d'abord, cache si hors ligne */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(r => { const cp = r.clone(); caches.open(SHELL).then(c => c.put('./index.html', cp)); return r; })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  /* le catalogue : réseau d'abord, pour qu'un dessin ajouté apparaisse tout de suite */
  if (url.origin === location.origin && url.pathname.endsWith('/catalogue.json')) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(r => { if (r && r.ok) { const cp = r.clone(); caches.open(SHELL).then(c => c.put(req, cp)); } return r; })
        .catch(() => caches.match(req))
    );
    return;
  }

  /* dessins SVG : cache d'abord, mis en cache à la première ouverture */
  if (url.origin === location.origin && /\/dessins\/.+\.svg$/i.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(r => {
        if (r && r.ok) { const cp = r.clone(); caches.open(DRAWINGS).then(c => c.put(req, cp)); }
        return r;
      }))
    );
    return;
  }

  /* même origine : cache d'abord puis réseau */
  if (url.origin === location.origin) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(r => {
        if (r && r.ok) { const cp = r.clone(); caches.open(SHELL).then(c => c.put(req, cp)); }
        return r;
      }).catch(() => hit))
    );
    return;
  }

  /* polices Google : on sert le cache si le réseau tombe */
  e.respondWith(
    fetch(req)
      .then(r => { if (r && r.ok) { const cp = r.clone(); caches.open(SHELL).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req))
  );
});
