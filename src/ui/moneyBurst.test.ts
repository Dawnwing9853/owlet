import { describe, expect, it } from 'vitest'
import { BURST_PIECES, makeBurst, prefersReducedMotion } from './moneyBurst'

/** Small seeded generator so the test sees the same burst every run. */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('makeBurst', () => {
  it('throws a dozen pieces, mostly coins with some notes', () => {
    const pieces = makeBurst(seeded(1))
    expect(pieces).toHaveLength(BURST_PIECES)
    expect(pieces.filter((p) => p.kind === 'note')).toHaveLength(4)
    expect(new Set(pieces.map((p) => p.id)).size).toBe(BURST_PIECES)
  })

  it('always throws upwards, to both sides, within reach', () => {
    for (const seed of [1, 2, 3, 42, 999]) {
      const pieces = makeBurst(seeded(seed))
      for (const p of pieces) {
        expect(p.dy).toBeLessThan(0)
        expect(Math.hypot(p.dx, p.dy)).toBeLessThanOrEqual(85)
        expect(p.delay).toBeGreaterThanOrEqual(0)
        expect(p.delay).toBeLessThanOrEqual(60)
      }
      expect(pieces.some((p) => p.dx < -20)).toBe(true)
      expect(pieces.some((p) => p.dx > 20)).toBe(true)
    }
  })

  it('spins coins more than notes', () => {
    const pieces = makeBurst(() => 0.999)
    for (const p of pieces) expect(Math.abs(p.rot)).toBeLessThanOrEqual(p.kind === 'coin' ? 360 : 90)
    expect(Math.max(...pieces.filter((p) => p.kind === 'coin').map((p) => p.rot))).toBeGreaterThan(90)
  })

  it('is the same burst for the same randomness', () => {
    expect(makeBurst(seeded(7))).toEqual(makeBurst(seeded(7)))
  })
})

describe('prefersReducedMotion', () => {
  const win = (matches: boolean) => ({ matchMedia: () => ({ matches }) }) as unknown as Window

  it('reads the media query', () => {
    expect(prefersReducedMotion(win(true))).toBe(true)
    expect(prefersReducedMotion(win(false))).toBe(false)
  })

  it('is false when there is no window or no matchMedia', () => {
    expect(prefersReducedMotion(undefined)).toBe(false)
    expect(prefersReducedMotion({} as Window)).toBe(false)
  })
})
