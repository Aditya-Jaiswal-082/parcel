// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
// Makes the site installable and shows a proper page when there is no connection.
// Only the site's own files are kept on the phone. Nothing from /api is ever stored.
const FILES = 'files-v1';
const OFFLINE = ['/offline.html', '/icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(FILES).then((c) => c.addAll(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== FILES).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api')) return;
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
    return;
  }
  // Built files have their fingerprint in the name, so a stored copy is always right
  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.open(FILES).then(async (cache) => {
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) {
          cache.put(request, res.clone());
          const keys = await cache.keys();
          if (keys.length > 120) await Promise.all(keys.slice(OFFLINE.length, 40).map((k) => cache.delete(k)));
        }
        return res;
      })
    );
    return;
  }
  if (OFFLINE.includes(url.pathname)) e.respondWith(caches.match(request).then((hit) => hit || fetch(request)));
});
