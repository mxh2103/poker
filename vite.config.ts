import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * Emits sw.js with the exact list of built files, so the app works offline after
 * the first visit. Every build gets a new cache name; on activate only this deployment's older caches are removed.
 */
function offlineServiceWorker(): Plugin {
  return {
    name: 'offline-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', './index.html', './manifest.webmanifest', './favicon.svg', ...Object.keys(bundle).map((f) => `./${f}`)]
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `// Generated at build time. Cache-first for app files, nothing else is fetched.
// Cache names carry this deployment's scope, so other apps on the same origin keep their caches.
const PREFIX = 'fuf:' + self.registration.scope + ':'
const CACHE = PREFIX + ${JSON.stringify(Date.now().toString(36))}
const FILES = ${JSON.stringify(files)}
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})
const fromCache = (req) => caches.open(CACHE).then((c) => c.match(req, { ignoreVary: true, ignoreSearch: true }))
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  // Navigations (also #/beamer) are served by the cached index.html when offline.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => fromCache('./index.html')))
    return
  }
  e.respondWith(fromCache(req).then((hit) => hit || fetch(req)))
})
`,
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Relative paths: works from any folder or static host, also as file served from a subpath.
  base: './',
  plugins: [react(), offlineServiceWorker()],
})
