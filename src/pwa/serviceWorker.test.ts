import { describe, expect, it, vi } from 'vitest'
import { serviceWorker, swSource, type SwScope } from './serviceWorker'
import { registerServiceWorker } from './register'

const SCOPE = 'https://example.test/owlet/'

type Listener = (event: never) => void

/** A small in-memory stand-in for the service-worker global. */
function fakeScope(fetchImpl: (req: Request | string) => Promise<Response>) {
  const store = new Map<string, Map<string, Response>>()
  const listeners = new Map<string, Listener>()
  const timers: Array<() => void> = []
  const keyOf = (r: Request | string) => (typeof r === 'string' ? r : r.url)
  const openSync = (name: string) => {
    if (!store.has(name)) store.set(name, new Map())
    return store.get(name)!
  }
  const self: SwScope = {
    registration: { scope: SCOPE },
    location: { origin: 'https://example.test' },
    caches: {
      async open(name) {
        const c = openSync(name)
        return {
          async addAll(urls) {
            for (const u of urls) c.set(u, new Response(`cached ${u}`))
          },
          async match(r) {
            return c.get(keyOf(r))?.clone()
          },
          async put(r, res) {
            c.set(keyOf(r), res)
          },
        }
      },
      async keys() {
        return [...store.keys()]
      },
      async delete(name) {
        return store.delete(name)
      },
      async match(r, options) {
        const names = options?.cacheName ? [options.cacheName] : [...store.keys()]
        for (const n of names) {
          const hit = store.get(n)?.get(keyOf(r))
          if (hit) return hit.clone()
        }
        return undefined
      },
    },
    clients: { claim: vi.fn(async () => {}) },
    fetch: vi.fn(fetchImpl),
    skipWaiting: vi.fn(async () => {}),
    addEventListener(type, listener) {
      listeners.set(type, listener)
    },
    setTimeout(handler) {
      timers.push(handler)
      return timers.length
    },
  }
  return { self, store, listeners, timers }
}

async function runLifecycle(type: 'install' | 'activate', listeners: Map<string, Listener>) {
  let p: Promise<unknown> = Promise.resolve()
  listeners.get(type)!({ waitUntil: (x: Promise<unknown>) => (p = x) } as never)
  await p
}

/** Sends a fetch event; returns the response, or undefined when the worker left it alone. */
async function dispatchFetch(listeners: Map<string, Listener>, request: Request) {
  let res: Promise<Response> | undefined
  listeners.get('fetch')!({ request, respondWith: (r: Promise<Response>) => (res = r) } as never)
  return res
}

function navRequest(url: string) {
  // Node's Request refuses mode 'navigate', so the worker sees it through a plain object.
  return { url, method: 'GET', mode: 'navigate' } as unknown as Request
}

const FILES = ['index.html', 'assets/app-abc.js', 'icons/icon.svg']

describe('service worker', () => {
  it('caches every file of the build on install and takes over at once', async () => {
    const { self, store, listeners } = fakeScope(() => Promise.reject(new Error('offline')))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    expect([...store.get('owlet-v1')!.keys()]).toEqual([
      `${SCOPE}index.html`,
      `${SCOPE}assets/app-abc.js`,
      `${SCOPE}icons/icon.svg`,
    ])
    expect(self.skipWaiting).toHaveBeenCalled()
  })

  it('drops caches of older builds on activate, and leaves other caches alone', async () => {
    const { self, store, listeners } = fakeScope(() => Promise.reject(new Error('offline')))
    store.set('owlet-old', new Map())
    store.set('someone-else', new Map())
    serviceWorker(self, 'v2', FILES)
    await runLifecycle('install', listeners)
    await runLifecycle('activate', listeners)
    expect([...store.keys()].sort()).toEqual(['owlet-v2', 'someone-else'])
    expect(self.clients.claim).toHaveBeenCalled()
  })

  it('serves files from the cache before the network', async () => {
    const { self, listeners } = fakeScope(() => Promise.resolve(new Response('network')))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    const res = await dispatchFetch(listeners, new Request(`${SCOPE}assets/app-abc.js`))
    expect(await res!.text()).toBe(`cached ${SCOPE}assets/app-abc.js`)
    expect(self.fetch).not.toHaveBeenCalled()
  })

  it('goes to the network for a file it does not have', async () => {
    const { self, listeners } = fakeScope(() => Promise.resolve(new Response('network')))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    const res = await dispatchFetch(listeners, new Request(`${SCOPE}assets/new.js`))
    expect(await res!.text()).toBe('network')
  })

  it('leaves other sites, other paths and non-GET requests to the browser', async () => {
    const { self, listeners } = fakeScope(() => Promise.resolve(new Response('network')))
    serviceWorker(self, 'v1', FILES)
    expect(await dispatchFetch(listeners, new Request('https://line.me/R/share'))).toBeUndefined()
    expect(await dispatchFetch(listeners, new Request('https://example.test/other-app/x.js'))).toBeUndefined()
    expect(
      await dispatchFetch(listeners, new Request(`${SCOPE}x`, { method: 'POST', body: 'a' })),
    ).toBeUndefined()
  })

  it('opens the app from the network when online, and refreshes the cached index', async () => {
    const { self, store, listeners } = fakeScope(() => Promise.resolve(new Response('fresh index')))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    const res = await dispatchFetch(listeners, navRequest(SCOPE))
    expect(await res!.text()).toBe('fresh index')
    await Promise.resolve()
    await new Promise((r) => setTimeout(r, 0))
    expect(await store.get('owlet-v1')!.get(`${SCOPE}index.html`)!.text()).toBe('fresh index')
  })

  it('opens the cached app when offline', async () => {
    const { self, listeners } = fakeScope(() => Promise.reject(new TypeError('offline')))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    const res = await dispatchFetch(listeners, navRequest(`${SCOPE}?from=home`))
    expect(await res!.text()).toBe(`cached ${SCOPE}index.html`)
  })

  it('opens the cached app when the network is too slow', async () => {
    const { self, listeners, timers } = fakeScope(() => new Promise<Response>(() => {}))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    const pending = dispatchFetch(listeners, navRequest(SCOPE))
    timers.forEach((t) => t())
    expect(await (await pending)!.text()).toBe(`cached ${SCOPE}index.html`)
  })

  it('uses the cached app when the server answers with an error, and the error when nothing is cached', async () => {
    const { self, listeners } = fakeScope(() => Promise.resolve(new Response('gone', { status: 404 })))
    serviceWorker(self, 'v1', FILES)
    const before = await dispatchFetch(listeners, navRequest(SCOPE))
    expect((await before!).status).toBe(404)
    await runLifecycle('install', listeners)
    const after = await dispatchFetch(listeners, navRequest(SCOPE))
    expect(await after!.text()).toBe(`cached ${SCOPE}index.html`)
  })

  it('falls back to an older build’s index, then to a network error, when offline', async () => {
    const { self, store, listeners } = fakeScope(() => Promise.reject(new TypeError('offline')))
    serviceWorker(self, 'v2', FILES)
    const none = await dispatchFetch(listeners, navRequest(SCOPE))
    expect((await none!).type).toBe('error')
    store.set('owlet-v1', new Map([[`${SCOPE}index.html`, new Response('old index')]]))
    const old = await dispatchFetch(listeners, navRequest(SCOPE))
    expect(await old!.text()).toBe('old index')
  })

  it('a late answer after the timeout does not change the response', async () => {
    let answer: (r: Response) => void = () => {}
    const { self, listeners, timers } = fakeScope(() => new Promise<Response>((r) => (answer = r)))
    serviceWorker(self, 'v1', FILES)
    await runLifecycle('install', listeners)
    const pending = dispatchFetch(listeners, navRequest(SCOPE))
    timers.forEach((t) => t())
    answer(new Response('late'))
    expect(await (await pending)!.text()).toBe(`cached ${SCOPE}index.html`)
  })
})

describe('swSource', () => {
  it('is a script that runs the worker with this build’s version and files', async () => {
    const src = swSource('abc123', FILES)
    expect(src).toContain('build abc123')
    const { self, store, listeners } = fakeScope(() => Promise.reject(new Error('offline')))
    new Function('self', src)(self)
    await runLifecycle('install', listeners)
    expect(store.get('owlet-abc123')!.size).toBe(3)
  })
})

describe('registerServiceWorker', () => {
  it('registers sw.js in a production build only', () => {
    const register = vi.fn(() => Promise.resolve())
    const nav = { serviceWorker: { register } } as unknown as Navigator
    registerServiceWorker(nav, false)
    expect(register).not.toHaveBeenCalled()
    registerServiceWorker(nav, true)
    expect(register).toHaveBeenCalledWith('/sw.js')
  })

  it('does nothing where service workers are missing, and swallows a failed registration', async () => {
    registerServiceWorker({} as Navigator, true)
    const register = vi.fn(() => Promise.reject(new Error('blocked')))
    registerServiceWorker({ serviceWorker: { register } } as unknown as Navigator, true)
    await Promise.resolve()
    expect(register).toHaveBeenCalled()
  })
})
