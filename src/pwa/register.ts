/**
 * Registers the offline service worker (`sw.js`, written by the build). Only in a production
 * build: in `npm run dev` there is no `sw.js`, and a cached app would hide code changes.
 */
export function registerServiceWorker(nav: Navigator = navigator, prod = import.meta.env.PROD): void {
  if (!prod || !('serviceWorker' in nav)) return
  const url = `${import.meta.env.BASE_URL}sw.js`
  // A failed registration only means no offline copy; the app itself still works.
  nav.serviceWorker.register(url).catch(() => {})
}
