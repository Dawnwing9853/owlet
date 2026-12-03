/**
 * The offline service worker (P6). No package: the build turns this function into `sw.js`
 * with `swSource()` (see `vite-plugins/serviceWorker.ts`), and the tests call it directly with
 * a fake `self`.
 *
 * The function body must not use anything from outside it (no imports, no module variables),
 * because only its source text ends up in `sw.js`.
 *
 * - install: caches every file of this build under `owlet-<version>`.
 * - activate: takes over open pages at once and deletes caches of older builds.
 * - opening the app: tries the network for a fresh `index.html` (so an update shows up),
 *   and falls back to the cached one when offline or after `NAV_TIMEOUT_MS`.
 * - other same-origin GETs: the cached copy first, then the network.
 * - anything else (other sites, POST): left to the browser.
 */

/** The parts of the service-worker global this code uses (typed loosely, for the tests' fake). */
export interface SwScope {
  registration: { scope: string }
  location: { origin: string }
  caches: {
    open(name: string): Promise<{
      addAll(urls: string[]): Promise<void>
      match(request: Request | string): Promise<Response | undefined>
      put(request: Request | string, response: Response): Promise<void>
    }>
    keys(): Promise<string[]>
    delete(name: string): Promise<boolean>
    match(request: Request | string, options?: { cacheName?: string }): Promise<Response | undefined>
  }
  clients: { claim(): Promise<void> }
  fetch(request: Request | string): Promise<Response>
  skipWaiting(): Promise<void>
  addEventListener(type: string, listener: (event: never) => void): void
  setTimeout(handler: () => void, ms: number): unknown
}

interface ExtendableEvent {
  waitUntil(promise: Promise<unknown>): void
}

interface FetchEvent extends ExtendableEvent {
  request: Request
  respondWith(response: Promise<Response>): void
}

export function serviceWorker(self: SwScope, version: string, files: string[]): void {
  const NAV_TIMEOUT_MS = 3000
  const PREFIX = 'owlet-'
  const CACHE = PREFIX + version
  const scope = self.registration.scope
  const urls = files.map((f) => new URL(f, scope).href)
  const indexUrl = new URL('index.html', scope).href

  self.addEventListener('install', (event: ExtendableEvent) => {
    event.waitUntil(
      self.caches
        .open(CACHE)
        .then((cache) => cache.addAll(urls))
        .then(() => self.skipWaiting()),
    )
  })

  self.addEventListener('activate', (event: ExtendableEvent) => {
    event.waitUntil(
      self.caches
        .keys()
        .then((names) =>
          Promise.all(
            names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => self.caches.delete(n)),
          ),
        )
        .then(() => self.clients.claim()),
    )
  })

  const cachedIndex = (): Promise<Response> =>
    self.caches.match(indexUrl, { cacheName: CACHE }).then((hit) => {
      if (hit) return hit
      return self.caches.match(indexUrl).then((any) => any ?? Response.error())
    })

  const openApp = (request: Request): Promise<Response> =>
    new Promise<Response>((resolve) => {
      let done = false
      const finish = (response: Promise<Response>): void => {
        if (done) return
        done = true
        resolve(response)
      }
      self.setTimeout(() => finish(cachedIndex()), NAV_TIMEOUT_MS)
      self.fetch(request).then(
        (response) => {
          if (response.ok) {
            const copy = response.clone()
            void self.caches.open(CACHE).then((cache) => cache.put(indexUrl, copy))
            finish(Promise.resolve(response))
          } else {
            finish(cachedIndex().then((hit) => (hit.type === 'error' ? response : hit)))
          }
        },
        () => finish(cachedIndex()),
      )
    })

  const cacheFirst = (request: Request): Promise<Response> =>
    self.caches.match(request).then((hit) => hit ?? self.fetch(request))

  self.addEventListener('fetch', (event: FetchEvent) => {
    const request = event.request
    if (request.method !== 'GET') return
    const url = new URL(request.url)
    if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return
    event.respondWith(request.mode === 'navigate' ? openApp(request) : cacheFirst(request))
  })
}

/** The text of `sw.js` for one build. */
export function swSource(version: string, files: string[]): string {
  return `/* Owlet$ offline cache, build ${version} */\n(${serviceWorker.toString()})(self, ${JSON.stringify(version)}, ${JSON.stringify(files)});\n`
}
