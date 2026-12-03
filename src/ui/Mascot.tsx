import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { BURST_MS, MAX_BURSTS, makeBurst, prefersReducedMotion, type Piece } from './moneyBurst'

/**
 * The owl above an empty state. Tapping it throws coins and notes out of the wallet
 * (owner's request, 2026-12-03). It is decoration: hidden from screen readers and not in the
 * tab order, so it never gets between the owner and the real action. With reduced motion
 * only the press answers. Pieces never take taps, and timers (not animation events) clear them.
 */
export function Mascot() {
  const [bursts, setBursts] = useState<{ id: number; pieces: Piece[] }[]>([])
  const nextId = useRef(0)
  const timers = useRef(new Set<number>())

  useEffect(() => {
    const pending = timers.current
    return () => pending.forEach((t) => window.clearTimeout(t))
  }, [])

  function toss() {
    if (prefersReducedMotion()) return
    const id = nextId.current++
    setBursts((b) => [...b.slice(-(MAX_BURSTS - 1)), { id, pieces: makeBurst() }])
    const t = window.setTimeout(() => {
      timers.current.delete(t)
      setBursts((b) => b.filter((x) => x.id !== id))
    }, BURST_MS + 100)
    timers.current.add(t)
  }

  return (
    <div className="relative mx-auto h-24 w-24">
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        className="mascot press"
        onClick={toss}
        data-testid="mascot"
      >
        <img src={`${import.meta.env.BASE_URL}icons/mascot.svg`} alt="" width={96} height={96} />
      </button>
      {bursts.map((b) =>
        b.pieces.map((p) => (
          <span
            key={`${b.id}-${p.id}`}
            className="burst-piece"
            data-testid="burst-piece"
            style={
              {
                '--dx': `${p.dx}px`,
                '--dy': `${p.dy}px`,
                '--rot': `${p.rot}deg`,
                '--delay': `${p.delay}ms`,
              } as CSSProperties
            }
          >
            {p.kind === 'coin' ? <Coin /> : <Note />}
          </span>
        )),
      )}
    </div>
  )
}

/* The same coin and note as in mascot.svg, so the pieces look like they came out of it. */
function Coin() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="9" fill="#D4A017" stroke="#8A6508" strokeWidth="1.6" />
      <path
        d="M8 5.5 V14.5 M8 5.5 H11 A2.2 2.2 0 0 1 11 10 H8 M8 10 H11.5 A2.25 2.25 0 0 1 11.5 14.5 H8 M10 4 V16"
        fill="none"
        stroke="#5E4405"
        strokeWidth="1.3"
      />
    </svg>
  )
}

function Note() {
  return (
    <svg width="30" height="17" viewBox="0 0 44 24" aria-hidden="true">
      <rect x="1" y="1" width="42" height="22" rx="2" fill="#A3B77F" stroke="#3F5724" strokeWidth="1.4" />
      <circle cx="31" cy="12" r="5" fill="none" stroke="#3F5724" strokeWidth="1.2" />
      <rect x="8" y="8" width="9" height="2" fill="#3F5724" />
      <rect x="8" y="13" width="6" height="2" fill="#3F5724" />
    </svg>
  )
}
