// Service worker : coquille de l'application hors ligne.
const VERSION = 'astro-v3';
const SHELL = [
 "./",
 "index.html",
 "manifest.webmanifest",
 "css/style.css",
 "data/constellations.json",
 "data/land.json",
 "data/messier.json",
 "data/meteors.json",
 "data/milkyway.json",
 "data/stars.json",
 "icons/icon-192.png",
 "textures/jupiter.jpg",
 "textures/mars.jpg",
 "textures/moon.jpg",
 "textures/neptune.jpg",
 "textures/saturn.jpg",
 "textures/venus.jpg",
 "icons/icon-512.png",
 "icons/icon.svg",
 "icons/maskable-512.png",
 "js/ambient.js",
 "js/app.js",
 "js/core/audio.js",
 "js/core/badges.js",
 "js/core/bodies.js",
 "js/core/catalog.js",
 "js/core/coords.js",
 "js/core/events.js",
 "js/core/format.js",
 "js/core/ics.js",
 "js/core/iss.js",
 "js/core/journal.js",
 "js/core/live.js",
 "js/core/night.js",
 "js/core/observe.js",
 "js/globe.js",
 "js/data.js",
 "js/lib.js",
 "js/moonrender.js",
 "js/notify.js",
 "js/skyfx.js",
 "js/objects.js",
 "js/ui.js",
 "js/views/catalog.js",
 "js/views/challenges.js",
 "js/views/events.js",
 "js/views/iss.js",
 "js/views/journal.js",
 "js/views/learn.js",
 "js/views/live.js",
 "js/views/planets.js",
 "js/views/sky.js",
 "js/views/solar3d.js",
 "js/views/tonight.js",
 "js/weather.js",
 "vendor/astronomy-engine-2.1.19.js",
 "vendor/satellite-5.0.0.es.js",
 "vendor/three-0.160.0.module.min.js"
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // Réseau d'abord (contenu à jour), cache en secours hors ligne
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return r; }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    // Bibliothèques aux versions figées : cache d'abord
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); } return res; })));
  }
  // API (Open-Meteo, CelesTrak) : réseau direct, l'application gère le hors-ligne.
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => { for (const c of list) if ('focus' in c) return c.focus(); return self.clients.openWindow('./'); }));
});
