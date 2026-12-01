import { describe, expect, it } from 'vitest'
import { receiptFileName } from './shareImage'

describe('receiptFileName', () => {
  it.each([
    ['BBQ night', '2026-12-01', 'owlet-BBQ-night-2026-12-01.png'],
    ['  a/b:c*d?  ', '2026-12-01', 'owlet-a-b-c-d-2026-12-01.png'],
    ['หมูกระทะ', '2026-12-01', 'owlet-bill-2026-12-01.png'],
    ['', '2026-12-01', 'owlet-bill-2026-12-01.png'],
    ['หมู BBQ 5', '2026-12-01', 'owlet-BBQ-5-2026-12-01.png'],
    ['x'.repeat(100), '2026-12-01', `owlet-${'x'.repeat(40)}-2026-12-01.png`],
  ])('%j → %s', (title, date, expected) => {
    expect(receiptFileName(title, date)).toBe(expected)
  })
})
