import { useEffect, type RefObject } from 'react'

/**
 * Publishes a pinned bar's real height as `--bar-h`, which the stylesheet adds
 * to `scroll-padding-bottom`. The bar grows with larger text and extra rows, so
 * a fixed guess would let a focused field end up hidden behind it.
 */
export function useBarHeight(bar: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = bar.current
    if (!element) return
    const root = document.documentElement
    // Also reports 0 when the screen is hidden, which is what we want then.
    const observer = new ResizeObserver(() => root.style.setProperty('--bar-h', `${element.offsetHeight}px`))
    observer.observe(element)
    return () => {
      observer.disconnect()
      root.style.removeProperty('--bar-h')
    }
  }, [bar])
}
