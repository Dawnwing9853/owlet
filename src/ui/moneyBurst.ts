/**
 * Tapping the owl throws a handful of coins and notes out of its wallet (owner's request,
 * 2026-12-03). This file only decides where each piece flies; Mascot.tsx draws them and
 * index.css (.burst-piece) moves them. Pieces fly up and outwards, then fall.
 */

export type PieceKind = 'coin' | 'note'

export interface Piece {
  id: number
  kind: PieceKind
  /** Sideways travel in px at the end of the flight (negative = left). */
  dx: number
  /** Peak height in px above the owl (always negative: up). Gravity adds the fall in CSS. */
  dy: number
  /** Total spin in degrees. Coins spin more than notes. */
  rot: number
  /** Start delay in ms, so the pieces don't all leave in the same frame. */
  delay: number
}

export const BURST_PIECES = 12
/** One flight, in ms. Longer than --dur-in on purpose: a throw needs time to fall. */
export const BURST_MS = 800
/** Most bursts on screen at once; a fast tapper drops the oldest. */
export const MAX_BURSTS = 3

/** Fan from 160° to 20° (pointing up), in radians, measured the screen way (y down). */
const FAN_FROM = (-160 * Math.PI) / 180
const FAN_TO = (-20 * Math.PI) / 180

/**
 * One burst. Angles are spread evenly across the fan with a little jitter, so every burst
 * looks full on both sides; `random` is injectable for tests.
 */
export function makeBurst(random: () => number = Math.random, count = BURST_PIECES): Piece[] {
  const step = (FAN_TO - FAN_FROM) / count
  return Array.from({ length: count }, (_, i) => {
    const angle = FAN_FROM + step * (i + 0.15 + random() * 0.7)
    const distance = 46 + random() * 38
    const kind: PieceKind = i % 3 === 1 ? 'note' : 'coin'
    const spin = kind === 'coin' ? 360 : 90
    return {
      id: i,
      kind,
      dx: Math.round(Math.cos(angle) * distance),
      dy: Math.round(Math.min(-12, Math.sin(angle) * distance)),
      rot: Math.round((random() * 2 - 1) * spin),
      delay: Math.round(random() * 60),
    }
  })
}

/** True when the phone asks for less motion; then the owl only answers the press. */
export function prefersReducedMotion(win: Pick<Window, 'matchMedia'> | undefined = globalThis.window) {
  return win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}
