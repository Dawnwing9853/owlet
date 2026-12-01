import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { myBalances } from './ledger'
import { reminderLines, reminderText } from './reminder'
import { entries as anyEntries, PEOPLE } from './testing/arbitraries'
import type { Bill, Entry, Group, Loan, Repay } from './types'

const bill = (id: string, date: string, title: string, payers: Bill['payers'], owed: Bill['owed']): Bill => ({
  kind: 'bill',
  id,
  title,
  date,
  items: [],
  payers,
  owed,
  servicePct: 0,
  vat: false,
  discount: 0,
})

const loan = (id: string, date: string, lenderId: string, borrowerId: string, amount: number, note?: string): Loan => ({
  kind: 'loan',
  id,
  date,
  lenderId,
  borrowerId,
  amount,
  ...(note === undefined ? {} : { note }),
})

const repay = (id: string, date: string, fromId: string, toId: string, amount: number): Repay => ({
  kind: 'repay',
  id,
  date,
  fromId,
  toId,
  amount,
})

const lines = (entries: Entry[], net: number) =>
  reminderLines(entries, 'me', 'p1', net).map(({ entry, change }) => [entry.id, change])

describe('reminderLines', () => {
  it('lists what they owe me, oldest first, skipping entries without them', () => {
    const entries = [
      loan('l2', '2026-11-29', 'me', 'p1', 6000, 'ค่าแท็กซี่'),
      bill('b1', '2026-11-28', 'หมูกระทะ', { me: 36000 }, { me: 18000, p1: 18000 }),
      loan('other', '2026-11-28', 'me', 'p2', 500),
    ]
    expect(lines(entries, 24000)).toEqual([
      ['b1', 18000],
      ['l2', 6000],
    ])
  })

  it('keeps entries in stored order on the same day', () => {
    const entries = [loan('a', '2026-11-01', 'me', 'p1', 100), loan('b', '2026-11-01', 'me', 'p1', 200)]
    expect(lines(entries, 300)).toEqual([
      ['a', 100],
      ['b', 200],
    ])
  })

  it('shows partial repayments as negative lines', () => {
    const entries = [loan('l', '2026-11-01', 'me', 'p1', 1000), repay('r', '2026-11-02', 'p1', 'me', 400)]
    expect(lines(entries, 600)).toEqual([
      ['l', 1000],
      ['r', -400],
    ])
  })

  it('starts again after the debt was last at zero', () => {
    const entries = [
      loan('old', '2026-10-01', 'me', 'p1', 1000),
      repay('paid', '2026-10-05', 'p1', 'me', 1000),
      loan('new', '2026-11-01', 'me', 'p1', 300),
    ]
    expect(lines(entries, 300)).toEqual([['new', 300]])
  })

  it('counts only the part after zero when an entry turned the debt around', () => {
    const entries = [loan('mine', '2026-10-01', 'p1', 'me', 200), loan('theirs', '2026-11-01', 'me', 'p1', 500)]
    expect(lines(entries, 300)).toEqual([['theirs', 300]])
  })

  it('counts a bill where they paid for me as lowering what they owe', () => {
    const entries = [
      loan('l', '2026-11-01', 'me', 'p1', 1000),
      bill('b', '2026-11-02', 'กาแฟ', { p1: 200 }, { me: 100, p1: 100 }),
    ]
    expect(lines(entries, 900)).toEqual([
      ['l', 1000],
      ['b', -100],
    ])
  })

  it('gives nothing when the lines would not add up to the amount shown', () => {
    expect(lines([loan('l', '2026-11-01', 'me', 'p1', 1000)], 700)).toEqual([])
  })

  it('property: without simplified groups the lines always add up to what they owe', () => {
    const groups: Group[] = []
    fc.assert(
      fc.property(anyEntries, fc.constantFrom(...PEOPLE.slice(1)), (entries, personId) => {
        const plain = entries.map((e) => ({ ...e, groupId: undefined }))
        const net = myBalances(plain, groups, 'me').people.find((p) => p.personId === personId)?.net ?? 0
        const result = reminderLines(plain, 'me', personId, net)
        expect(result.reduce((sum, l) => sum + l.change, 0)).toBe(net)
        expect(result.every((l) => l.change !== 0)).toBe(true)
      }),
    )
  })
})

describe('reminderText', () => {
  const formatDate = (date: string) => `[${date}]`

  it('writes the total, each line and my PromptPay', () => {
    const entries: Entry[] = [
      bill('b1', '2026-11-28', 'หมูกระทะ', { me: 36000 }, { me: 18000, p1: 18000 }),
      loan('l2', '2026-11-29', 'me', 'p1', 6000, ' ค่าแท็กซี่ '),
      repay('r3', '2026-11-30', 'p1', 'me', 1000),
    ]
    const text = reminderText({
      name: 'ต้น',
      amount: 23000,
      lines: reminderLines(entries, 'me', 'p1', 23000),
      promptPayId: '0812345678',
      formatDate,
    })
    expect(text).toBe(
      [
        'ต้น ค้างเรา ฿230.00 นะ',
        '- หมูกระทะ [2026-11-28] ฿180.00',
        '- ยืม ค่าแท็กซี่ [2026-11-29] ฿60.00',
        '- คืนแล้ว [2026-11-30] -฿10.00',
        'โอนพร้อมเพย์ 0812345678 ได้เลย',
      ].join('\n'),
    )
  })

  it('names untitled bills and loans without a note plainly, and leaves PromptPay out when not set', () => {
    const entries: Entry[] = [
      bill('b', '2026-11-01', '  ', { me: 200 }, { me: 100, p1: 100 }),
      loan('l', '2026-11-02', 'me', 'p1', 50, '   '),
      loan('m', '2026-11-03', 'me', 'p1', 50),
    ]
    const text = reminderText({ name: 'ต้น', amount: 200, lines: reminderLines(entries, 'me', 'p1', 200), formatDate })
    expect(text).toBe(
      ['ต้น ค้างเรา ฿2.00 นะ', '- บิล [2026-11-01] ฿1.00', '- ยืมเงิน [2026-11-02] ฿0.50', '- ยืมเงิน [2026-11-03] ฿0.50'].join(
        '\n',
      ),
    )
  })

  it('refuses when they owe me nothing', () => {
    for (const amount of [0, -100, 1.5]) {
      expect(() => reminderText({ name: 'ต้น', amount, lines: [], formatDate })).toThrow(RangeError)
    }
  })
})
