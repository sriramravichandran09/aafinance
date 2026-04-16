const CACHE = 'aa-finance-v2'

// Skip waiting — activate immediately on update
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', e => {
  // Delete old cache versions
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)

  // Never intercept: Google APIs, OAuth, FX rate calls
  if (
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('oauth2.google') ||
    url.hostname.includes('frankfurter.app')
  ) return

  // For everything else: stale-while-revalidate
  // → serve cached version immediately, fetch + update cache in background
  e.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(e.request).then(cached => {
        const network = fetch(e.request).then(res => {
          if (res.ok) cache.put(e.request, res.clone())
          return res
        }).catch(() => cached) // offline: fall back to cache
        return cached || network
      })
    )
  )
})
