import { describe, expect, it } from 'vitest'
import { formatThaiDate } from './format'

describe('formatThaiDate', () => {
  it('shows Thai month names with a Christian Era year, like the date field', () => {
    expect(formatThaiDate('2026-11-27')).toBe('27 พ.ย. 2026')
    expect(formatThaiDate('2026-01-05')).toBe('5 ม.ค. 2026')
  })

  it('returns anything that is not a real date unchanged', () => {
    expect(formatThaiDate('2026-02-30')).toBe('2026-02-30')
    expect(formatThaiDate('soon')).toBe('soon')
  })
})
