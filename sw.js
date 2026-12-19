const CACHE = 'accompanist-v10';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'songs.js', 'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png', 'samples/drums/kick.mp3', 'samples/drums/snare.mp3', 'samples/drums/hihat.mp3',
  ...[36,39,42,45,48,51,54,57,60,63,66,69,72,75,78,81,84].map(m => `samples/piano/${m}.mp3`),
  ...[48,51,54,57,60,63,66,69,72,75,78,81,84].map(m => `samples/pad/${m}.mp3`),
  ...[48,51,54,57,60,63,66,69,72,75,78,81,84,87,90].map(m => `samples/strings/${m}.mp3`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Network first so updates show up; fall back to cache when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r;
  }).catch(() => caches.match(e.request)));
});
