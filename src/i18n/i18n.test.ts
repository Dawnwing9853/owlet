import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEntries, reminderText } from '../domain/reminder'
import type { Entry } from '../domain/types'
import { describeQuarantined, quarantineNotice } from '../storage/messages'
import { entryLabel } from '../features/balances/balances'
import { emptyForm, evaluate, firstProblem, sharerSummary, splitWholeBill } from '../features/bill/billForm'
import { LANGS, getLang, msg, personName, setLang } from './index'
import { en } from './en'
import { th, type Messages } from './th'

// Thai letters, vowels, tone marks and digits. Not ฿ (U+0E3F), which both languages use.
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E5B]/

type Leaf = string | ((...args: never[]) => string)
function leaves(node: unknown, path = ''): [string, Leaf][] {
  if (typeof node === 'string' || typeof node === 'function') return [[path, node as Leaf]]
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => leaves(value, path ? `${path}.${key}` : key))
}

afterEach(() => {
  vi.unstubAllGlobals()
  setLang('th')
})

describe('the two message sets', () => {
  it('have exactly the same keys', () => {
    expect(leaves(en).map(([path]) => path)).toEqual(leaves(th).map(([path]) => path))
  })

  it('English never contains a Thai letter, even when a message is built from arguments', () => {
    const sample = (fn: (...args: unknown[]) => string): string => {
      // Strings, numbers and booleans in turn: every message takes a mix of them.
      const tries: unknown[][] = [
        ['Ton', 'Dinner', '฿10.00'],
        [2, 'Ton', 'Dinner'],
        ['Ton', 3, '฿10.00'],
        [true, 'Ton', 'Dinner'],
        [1, true],
        [2, false],
        ['Ton', -5, '฿5.00'],
      ]
      return tries.map((args) => String(fn(...args))).join('|')
    }
    // The language picker writes each language's name in that language.
    const names = new Set(['language.thai'])
    for (const [path, value] of leaves(en)) {
      const text = typeof value === 'string' ? value : sample(value as (...args: unknown[]) => string)
      if (!names.has(path)) expect(text, path).not.toMatch(THAI)
      expect(text.trim(), path).not.toBe('')
    }
  })

  it('English has no leftover placeholder text such as undefined or NaN', () => {
    for (const [path, value] of leaves(en)) {
      if (typeof value !== 'string') continue
      expect(value, path).not.toMatch(/undefined|NaN|\[object/)
    }
  })

  it('Thai strings do contain Thai, apart from the few that are only symbols', () => {
    const exceptions = new Set(['receipt.vat', 'receipt.vat7', 'language.english'])
    for (const [path, value] of leaves(th)) {
      if (typeof value !== 'string' || exceptions.has(path)) continue
      expect(value, path).toMatch(THAI)
    }
  })

  it('keep the " · " that splits a status line, in both languages', () => {
    for (const messages of [th, en] as Messages[]) {
      const { problem } = messages
      for (const text of [
        problem.missingPrices(2),
        problem.badPrices(2),
        problem.badServicePct,
        problem.badDiscount,
      ]) {
        expect(text.split(' · ')).toHaveLength(2)
      }
    }
  })
})

describe('the language choice', () => {
  const store = () => {
    const data = new Map<string, string>()
    return {
      data,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
    }
  }

  it('starts in Thai and switches both ways', () => {
    expect(LANGS).toEqual(['th', 'en'])
    expect(getLang()).toBe('th')
    expect(msg()).toBe(th)
    setLang('en')
    expect(getLang()).toBe('en')
    expect(msg()).toBe(en)
    setLang('th')
    expect(msg()).toBe(th)
  })

  it('keeps the choice on this device', () => {
    const local = store()
    vi.stubGlobal('localStorage', local)
    setLang('en')
    expect(local.data.get('owlet:lang')).toBe('en')
    setLang('en')
    expect(local.data.size).toBe(1)
  })

  it('still switches when storage is not available', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    setLang('en')
    expect(getLang()).toBe('en')
  })

  it('names me "เรา" or "Me", and a nameless friend by the unknown-name text', () => {
    const me = { name: 'เรา', isMe: true }
    const ton = { name: 'ต้น', isMe: false }
    const nameless = { name: '(ไม่ทราบชื่อ)', isMe: false, needsName: true }
    expect([personName(me), personName(ton), personName(nameless)]).toEqual(['เรา', 'ต้น', '(ไม่ทราบชื่อ)'])
    setLang('en')
    expect([personName(me), personName(ton), personName(nameless)]).toEqual(['Me', 'ต้น', '(unknown name)'])
  })
})

describe('text built outside the screens follows the language', () => {
  const bill = (id: string, title: string): Entry => ({
    kind: 'bill',
    id,
    title,
    date: '2026-11-28',
    items: [{ id: 'i', name: 'x', price: 36000, sharedBy: ['me', 'p1'] }],
    payers: { me: 36000 },
    servicePct: 0,
    vat: false,
    discount: 0,
    owed: { me: 18000, p1: 18000 },
  })
  const loan: Entry = { kind: 'loan', id: 'l', date: '2026-11-29', lenderId: 'me', borrowerId: 'p1', amount: 6000, note: 'taxi' }
  const repay: Entry = { kind: 'repay', id: 'r', date: '2026-11-30', fromId: 'p1', toId: 'me', amount: 1000 }

  it('writes the reminder in English', () => {
    setLang('en')
    const entries = [bill('b', 'BBQ'), loan, repay]
    const text = reminderText({
      name: 'Ton',
      amount: 23000,
      lines: openEntries(entries, 'me', 'p1'),
      promptPayId: '0812345678',
      formatDate: (date) => `[${date}]`,
    })
    expect(text).toBe(
      ['Ton owes me ฿230.00', '- BBQ [2026-11-28] ฿170.00', '- Loan: taxi [2026-11-29] ฿60.00', 'You can pay by PromptPay to 0812345678'].join('\n'),
    )
    expect(text).not.toMatch(THAI)
  })

  it('labels entries in English', () => {
    setLang('en')
    const entries = [bill('b', ''), loan, repay, { ...repay, id: 'r2', billId: 'b' }, { ...loan, id: 'l2', note: undefined }]
    expect(entries.map((entry) => entryLabel(entry, entries))).toEqual([
      'Untitled bill',
      'Loan: taxi',
      'Repayment',
      'Repaid · Untitled bill',
      'Loan',
    ])
  })

  it('writes bill problems, sharer summaries and the default item name in English', () => {
    setLang('en')
    const form = emptyForm('2026-12-01', 'r0')
    expect(firstProblem(form, evaluate(form).breakdown)?.message).toBe('Add items first')
    expect(sharerSummary([], ['me', 'p1']).text).toBe('Nobody shares it yet')
    expect(sharerSummary(['me', 'p1'], ['me', 'p1']).text).toBe('Everyone (2)')
    expect(sharerSummary(['me'], ['me', 'p1']).text).toBe('1 of 2')
    expect(splitWholeBill(form, 'w').items.at(-1)?.name).toBe('Split evenly')
  })

  it('describes set-aside records in English', () => {
    setLang('en')
    expect(describeQuarantined({ collection: 'entries', raw: { kind: 'loan', note: 'x' }, problems: ['date'] })).toBe('Loan: bad date')
    expect(describeQuarantined({ collection: 'groups', raw: 'nope', problems: [] })).toBe('Group: missing or malformed data')
    expect(quarantineNotice([{ collection: 'groups', raw: 1, problems: [] }])?.message).toBe(
      '1 record can’t be read. Totals may be incomplete.',
    )
  })
})
