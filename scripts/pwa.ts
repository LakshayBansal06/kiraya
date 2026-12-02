import type { Plugin } from 'vite'

/** Files bigger than this are fetched on demand instead of precached at install. */
const PRECACHE_LIMIT = 700 * 1024
/** The PDF reader's worker and the small chunk that holds its URL: without both, a PDF cannot be read offline. */
const PDF_WORKER = /pdf\.worker.*\.m?js$/

/**
 * Writes the service worker at build time, versioned by the build so each deploy replaces the
 * previous cache. The app shell and page chunks are precached; heavier assets (the
 * on-device models' workers) are cached the first time they are used. The 27 MB WebAssembly
 * runtime and model weights are left to the browser and to the libraries' own caches.
 */
export function serviceWorker(): Plugin {
  let base = '/'
  return {
    name: 'kiraya-service-worker',
    apply: 'build',
    configResolved(c) {
      base = c.base
    },
    generateBundle(_, bundle) {
      const precache = Object.values(bundle)
        .filter(
          (f) =>
            PDF_WORKER.test(f.fileName) ||
            (/\.(js|css)$/.test(f.fileName) && !/worker/.test(f.fileName) && (f.type === 'chunk' ? f.code.length : String(f.source).length) <= PRECACHE_LIMIT),
        )
        .map((f) => base + f.fileName)
      const version = Date.now().toString(36)
      const shell = [base, `${base}manifest.webmanifest`, `${base}favicon.svg`, `${base}icon-192.png`]
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: source(version, base, [...shell, ...precache]) })
    },
  }
}

function source(version: string, base: string, precache: string[]) {
  return `// Generated at build time by scripts/pwa.ts.
const CACHE = 'kiraya-${version}'
const BASE = ${JSON.stringify(base)}
const PRECACHE = ${JSON.stringify(precache)}

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kiraya-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const FONTS = /^https:\\/\\/fonts\\.(googleapis|gstatic)\\.com\\//

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Pages: the network first so a deploy shows at once; the cached shell when offline.
  if (req.mode === 'navigate' && url.origin === location.origin && url.pathname.startsWith(BASE)) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
          return res
        })
        .catch(() => caches.match(req, { ignoreVary: true }).then((hit) => hit || caches.match(BASE, { ignoreVary: true }))),
    )
    return
  }

  // Hashed build assets never change: cache first. WebAssembly stays with the browser cache.
  const asset = url.origin === location.origin && url.pathname.startsWith(BASE) && !url.pathname.endsWith('.wasm')
  if (asset || FONTS.test(req.url)) {
    e.respondWith(
      caches.match(req, { ignoreVary: true }).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)) }
          return res
        }),
      ),
    )
  }
})
`
}
