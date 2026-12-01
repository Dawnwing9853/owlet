import { useEffect, useRef, useState } from 'react'

/**
 * Leaving takes a moment so the page can slide away. The timer, not the end of
 * the animation, finishes it, so nothing ever depends on an event that may not
 * fire. With reduced motion it is immediate.
 */
export function useExit(onDone: () => void, ms = 150) {
  const [leaving, setLeaving] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function leave() {
    if (leaving) return
    setLeaving(true)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    timer.current = window.setTimeout(() => done.current(), reduced ? 0 : ms)
  }

  return { leaving, leave }
}
