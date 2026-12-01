import { describe, expect, it } from 'vitest'
import type { Bill, Entry, Loan, Person, Repay } from '../../domain/types'
import { billRows, personEntries, personRows, totals } from './balances'

const person = (id: string): Person => ({ id, name: id, isMe: id === 'me' })
const people = ['me', 'p1', 'p2', 'p3'].map(person)

const loan = (id: string, date: string, lenderId: string, borrowerId: string, amount: number): Loan => ({
  kind: 'loan',
  id,
  date,
  lenderId,
  borrowerId,
  amount,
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
const bill = (id: string, date: string, payers: Bill['payers'], owed: Bill['owed']): Bill => ({
  kind: 'bill',
  id,
  title: id,
  date,
  items: [],
  payers,
  owed,
  servicePct: 0,
  vat: false,
  discount: 0,
})

describe('personRows', () => {
  const entries: Entry[] = [
    loan('a', '2026-11-01', 'me', 'p1', 500),
    loan('b', '2026-11-02', 'p2', 'me', 900),
    loan('c', '2026-11-03', 'me', 'p3', 500),
    loan('d', '2026-11-03', 'me', 'p2', 900),
  ]

  it('lists people with something open, biggest first, ties by id, leaving out settled ones', () => {
    expect(personRows([...entries, repay('r', '2026-11-04', 'p3', 'me', 500)], [], people, 'me')).toEqual([
      { person: person('p1'), net: 500 },
    ])
    expect(personRows(entries.slice(0, 3), [], people, 'me').map((r) => [r.person.id, r.net])).toEqual([
      ['p2', -900],
      ['p1', 500],
      ['p3', 500],
    ])
  })

  it('skips someone who has no person record', () => {
    expect(personRows(entries, [], [person('me')], 'me')).toEqual([])
  })

  it('adds up the two big numbers', () => {
    const rows = personRows(entries.slice(0, 3), [], people, 'me')
    expect(totals(rows)).toEqual({ owedToMe: 1000, iOwe: 900 })
    expect(totals([])).toEqual({ owedToMe: 0, iOwe: 0 })
  })
})

describe('personEntries', () => {
  it('lists what moved money between us, newest first, the later one first on the same day', () => {
    const entries: Entry[] = [
      loan('old', '2026-11-01', 'me', 'p1', 500),
      loan('other', '2026-11-05', 'me', 'p2', 100),
      loan('same1', '2026-11-03', 'me', 'p1', 100),
      repay('same2', '2026-11-03', 'p1', 'me', 50),
      bill('nothing-for-p1', '2026-11-04', { me: 100 }, { me: 100 }),
    ]
    expect(personEntries(entries, 'me', 'p1').map((e) => [e.entry.id, e.change])).toEqual([
      ['same2', -50],
      ['same1', 100],
      ['old', 500],
    ])
  })
})

describe('billRows', () => {
  const b1 = bill('b1', '2026-11-01', { me: 600 }, { me: 200, p1: 200, p2: 200 })
  const b2 = bill('b2', '2026-11-02', { me: 300 }, { me: 150, p1: 150 })
  const alone = bill('alone', '2026-11-03', { me: 100 }, { me: 100 })

  it('lists bills newest first with who still owes, and skips bills with only me', () => {
    const { open, settled } = billRows([b1, b2, alone], people, 'me')
    expect(settled).toEqual([])
    expect(open.map((r) => r.bill.id)).toEqual(['b2', 'b1'])
    expect(open[1]).toMatchObject({
      total: 600,
      people: [
        { person: person('p1'), owed: 200, open: 200 },
        { person: person('p2'), owed: 200, open: 200 },
      ],
    })
  })

  it('moves a bill to settled once everyone in it has paid', () => {
    const entries = [b1, b2, repay('r1', '2026-11-04', 'p1', 'me', 150, 'b2')]
    const { open, settled } = billRows(entries, people, 'me')
    expect(settled.map((r) => r.bill.id)).toEqual(['b2'])
    expect(open.map((r) => r.bill.id)).toEqual(['b1'])
  })

  it('leaves out people who have no record', () => {
    const { open } = billRows([b1], [person('me'), person('p1')], 'me')
    expect(open[0]!.people.map((p) => p.person.id)).toEqual(['p1'])
    expect(billRows([b1], [person('me')], 'me')).toEqual({ open: [], settled: [] })
  })
})
