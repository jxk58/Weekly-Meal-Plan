// Service worker for the installable app (D-019). It exists so browsers offer to install the
// app, and so a page that can't load shows an offline message instead of the browser's error.
// It never caches pages, data or Server Action responses: they come live from the database.
// Bump OFFLINE_CACHE when offline.html changes, so installed apps fetch the new copy.
const OFFLINE_CACHE = 'offline-v1'
const OFFLINE_URL = '/offline.html'

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, {cache: 'reload'})))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names.filter((name) => name !== OFFLINE_CACHE).map((name) => caches.delete(name)),
      )
      // Start the page request while the worker boots, so it adds no delay to page loads.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable()
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  // Only full page loads. Client-side navigations, Server Actions, form posts and assets go
  // straight to the network as if there were no worker.
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return

  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse
        return preloaded ?? (await fetch(event.request))
      } catch {
        return (await caches.match(OFFLINE_URL)) ?? Response.error()
      }
    })(),
  )
})
