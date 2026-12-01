import { afterEach, describe, expect, it } from 'vitest'
import { setLang } from '../i18n'
import { formatDate } from './format'

afterEach(() => setLang('th'))

describe('formatDate', () => {
  it('writes Thai month names with the Christian Era year', () => {
    expect(formatDate('2026-11-27')).toBe('27 พ.ย. 2026')
    expect(formatDate('2026-01-05')).toBe('5 ม.ค. 2026')
  })

  it('writes English month names with the same year', () => {
    setLang('en')
    expect(formatDate('2026-11-27')).toBe('27 Nov 2026')
    expect(formatDate('2026-01-05')).toBe('5 Jan 2026')
  })

  it('returns anything that is not a real date unchanged', () => {
    expect(formatDate('2026-02-30')).toBe('2026-02-30')
    expect(formatDate('soon')).toBe('soon')
  })
})
