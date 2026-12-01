import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { myBalances } from './ledger'
import { openEntries, reminderText } from './reminder'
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

const repay = (id: string, date: string, fromId: string, toId: string, amount: number, billId?: string): Repay => ({
  kind: 'repay',
  id,
  date,
  fromId,
  toId,
  amount,
  ...(billId === undefined ? {} : { billId }),
})

const lines = (entries: Entry[]) => openEntries(entries, 'me', 'p1').map(({ entry, open }) => [entry.id, open])

describe('openEntries', () => {
  it('lists what they owe me, oldest first, skipping entries without them', () => {
    const entries = [
      loan('l2', '2026-11-29', 'me', 'p1', 6000, 'ค่าแท็กซี่'),
      bill('b1', '2026-11-28', 'หมูกระทะ', { me: 36000 }, { me: 18000, p1: 18000 }),
      loan('other', '2026-11-28', 'me', 'p2', 500),
    ]
    expect(lines(entries)).toEqual([
      ['b1', 18000],
      ['l2', 6000],
    ])
  })

  it('keeps entries in stored order on the same day', () => {
    const entries = [loan('a', '2026-11-01', 'me', 'p1', 100), loan('b', '2026-11-01', 'me', 'p1', 200)]
    expect(lines(entries)).toEqual([
      ['a', 100],
      ['b', 200],
    ])
  })

  it('takes a repayment off the oldest open entries first', () => {
    const entries = [
      loan('l1', '2026-11-01', 'me', 'p1', 1000),
      loan('l2', '2026-11-02', 'me', 'p1', 500),
      repay('r', '2026-11-03', 'p1', 'me', 1200),
    ]
    expect(lines(entries)).toEqual([['l2', 300]])
  })

  it('lets a repayment linked to a bill pay that bill, even when an older one is open', () => {
    const entries = [
      loan('l1', '2026-11-01', 'me', 'p1', 1000),
      bill('b2', '2026-11-02', 'ชาบู', { me: 1000 }, { me: 500, p1: 500 }),
      repay('r', '2026-11-03', 'p1', 'me', 500, 'b2'),
    ]
    expect(lines(entries)).toEqual([['l1', 1000]])
  })

  it('carries what a linked repayment paid beyond its bill over to the oldest open entries', () => {
    const entries = [
      loan('l1', '2026-11-01', 'me', 'p1', 1000),
      bill('b2', '2026-11-02', 'ชาบู', { me: 1000 }, { me: 500, p1: 500 }),
      repay('r', '2026-11-03', 'p1', 'me', 800, 'b2'),
    ]
    expect(lines(entries)).toEqual([['l1', 700]])
  })

  it('treats a repayment linked to a deleted bill like any other', () => {
    const entries = [loan('l1', '2026-11-01', 'me', 'p1', 1000), repay('r', '2026-11-03', 'p1', 'me', 400, 'gone')]
    expect(lines(entries)).toEqual([['l1', 600]])
  })

  it('keeps an overpayment as what I owe them', () => {
    const entries = [loan('l1', '2026-11-01', 'me', 'p1', 1000), repay('r', '2026-11-03', 'p1', 'me', 1500)]
    expect(lines(entries)).toEqual([['r', -500]])
  })

  it('leaves out entries that were fully cleared', () => {
    const entries = [
      loan('old', '2026-10-01', 'me', 'p1', 1000),
      repay('paid', '2026-10-05', 'p1', 'me', 1000),
      loan('new', '2026-11-01', 'me', 'p1', 300),
    ]
    expect(lines(entries)).toEqual([['new', 300]])
  })

  it('lets money going the other way clear older debts', () => {
    const entries = [loan('mine', '2026-10-01', 'p1', 'me', 200), loan('theirs', '2026-11-01', 'me', 'p1', 500)]
    expect(lines(entries)).toEqual([['theirs', 300]])
  })

  it('counts a bill where they paid for me as lowering what they owe', () => {
    const entries = [
      loan('l', '2026-11-01', 'me', 'p1', 1000),
      bill('b', '2026-11-02', 'กาแฟ', { p1: 200 }, { me: 100, p1: 100 }),
    ]
    expect(lines(entries)).toEqual([['l', 900]])
  })

  it('property: without simplified groups the open amounts add up to the debt, all one way', () => {
    const groups: Group[] = []
    fc.assert(
      fc.property(anyEntries, fc.constantFrom(...PEOPLE.slice(1)), (entries, personId) => {
        const plain = entries.map((e) => ({ ...e, groupId: undefined }))
        const net = myBalances(plain, groups, 'me').people.find((p) => p.personId === personId)?.net ?? 0
        const result = openEntries(plain, 'me', personId)
        expect(result.reduce((sum, l) => sum + l.open, 0)).toBe(net)
        expect(result.every((l) => Math.sign(l.open) === Math.sign(net))).toBe(true)
      }),
    )
  })
})

describe('openEntries with bill links', () => {
  it('property: linking repayments to bills never changes the total that is open', () => {
    fc.assert(
      fc.property(anyEntries, fc.constantFrom(...PEOPLE.slice(1)), fc.array(fc.nat(20)), (entries, personId, picks) => {
        const plain = entries.map((e) => ({ ...e, groupId: undefined }))
        const billIds = plain.filter((e) => e.kind === 'bill').map((e) => e.id)
        const linked = plain.map((e, i) =>
          e.kind === 'repay' && billIds.length > 0 && picks[i] !== undefined
            ? { ...e, billId: billIds[picks[i]! % billIds.length]! }
            : e,
        )
        const net = myBalances(plain, [], 'me').people.find((p) => p.personId === personId)?.net ?? 0
        const sum = (list: Entry[]) => openEntries(list, 'me', personId).reduce((s, l) => s + l.open, 0)
        expect(sum(linked)).toBe(net)
        expect(sum(plain)).toBe(net)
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
      lines: openEntries(entries, 'me', 'p1'),
      promptPayId: '0812345678',
      formatDate,
    })
    expect(text).toBe(
      [
        'ต้น ค้างเรา ฿230.00 นะ',
        '- หมูกระทะ [2026-11-28] ฿170.00',
        '- ยืม ค่าแท็กซี่ [2026-11-29] ฿60.00',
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
    const text = reminderText({ name: 'ต้น', amount: 200, lines: openEntries(entries, 'me', 'p1'), formatDate })
    expect(text).toBe(
      ['ต้น ค้างเรา ฿2.00 นะ', '- บิล [2026-11-01] ฿1.00', '- ยืมเงิน [2026-11-02] ฿0.50', '- ยืมเงิน [2026-11-03] ฿0.50'].join(
        '\n',
      ),
    )
  })

  it('names a repayment line, if one is given', () => {
    const l = loan('l', '2026-11-01', 'me', 'p1', 1500)
    const r = repay('r', '2026-11-02', 'p1', 'me', 500)
    const lines = [
      { entry: l, open: 1500 },
      { entry: r, open: -500 },
    ]
    expect(reminderText({ name: 'ต้น', amount: 1000, lines, formatDate })).toBe(
      'ต้น ค้างเรา ฿10.00 นะ\n- ยืมเงิน [2026-11-01] ฿15.00\n- คืนแล้ว [2026-11-02] -฿5.00',
    )
  })

  it('leaves the lines out when they do not add up to the amount shown', () => {
    const lines = openEntries([loan('l', '2026-11-01', 'me', 'p1', 1000)], 'me', 'p1')
    expect(reminderText({ name: 'ต้น', amount: 700, lines, formatDate })).toBe('ต้น ค้างเรา ฿7.00 นะ')
  })

  it('refuses when they owe me nothing', () => {
    for (const amount of [0, -100, 1.5]) {
      expect(() => reminderText({ name: 'ต้น', amount, lines: [], formatDate })).toThrow(RangeError)
    }
  })
})
