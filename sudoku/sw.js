const CACHE_NAME = 'sudoku-shell-v4';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './styles.css?v=5',
  './sudoku.js?v=8',
  './puzzle-bank.js',
  './puzzles-easy.js',
  './puzzles-medium.js',
  './puzzles-hard.js',
  './puzzles-expert.js',
  './score-version.js?v=8',
  './game.js?v=8',
  './clock.js',
  './audio.js?v=3',
  './sound-cues.js',
  './icons.svg',
  './favicon.svg?v=3',
  './apple-touch-icon.png?v=4',
  './icon-192.png',
  './icon-512.png',
  './fonts/space-grotesk.woff2',
  './sounds/resolve.wav',
  './sounds/rounded-low.wav',
  './sounds/rounded-soft.wav',
  './sounds/rounded-warm.wav',
  './sounds/three-notes-low.wav',
  './sounds/wood-click-soft.wav',
  './sounds/wood-dry.wav',
  './sounds/wrong.wav'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('sudoku-shell-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scopePath = new URL('./', self.location.href).pathname;
  if (url.origin !== self.location.origin || !url.pathname.startsWith(scopePath)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put('./', response.clone());
        return response;
      } catch {
        return await cache.match(request) || await cache.match('./index.html') || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok && response.type === 'basic') await cache.put(request, response.clone());
      return response;
    } catch {
      return Response.error();
    }
  })());
});
