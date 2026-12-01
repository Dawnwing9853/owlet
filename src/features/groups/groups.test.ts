import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { myBalances } from '../../domain/ledger'
import { entries as anyEntries, PEOPLE } from '../../domain/testing/arbitraries'
import type { Entry, Group, Loan, Person } from '../../domain/types'
import { groupDebtRows, groupEntries, groupRows, personGroupRows } from './groups'

const people: Person[] = ['me', 'p1', 'p2'].map((id) => ({ id, name: id, isMe: id === 'me' }))
const group = (id: string, createdAt: number, over: Partial<Group> = {}): Group => ({
  id,
  name: id,
  memberIds: ['me', 'p1', 'p2'],
  createdAt,
  ...over,
})
const loan = (id: string, date: string, lenderId: string, borrowerId: string, amount: number, groupId?: string): Loan => ({
  kind: 'loan',
  id,
  date,
  lenderId,
  borrowerId,
  amount,
  ...(groupId === undefined ? {} : { groupId }),
})

describe('groupRows', () => {
  const groups = [group('old', 1), group('new', 2), group('done', 3, { archived: true }), group('gone', 0, { memberIds: ['me', 'x'] })]
  const entries = [loan('a', '2026-11-01', 'me', 'p1', 500, 'old'), loan('b', '2026-11-02', 'p2', 'me', 200, 'old')]

  it('shows what each group owes me and I owe, newest group first, archived last', () => {
    const rows = groupRows(entries, groups, people, 'me')
    expect(rows.map((r) => r.group.id)).toEqual(['new', 'old', 'gone', 'done'])
    const old = rows.find((r) => r.group.id === 'old')!
    expect([old.owedToMe, old.iOwe, old.settled]).toEqual([500, 200, false])
    expect(rows.find((r) => r.group.id === 'new')!.settled).toBe(true)
  })

  it('lists only members who exist', () => {
    const rows = groupRows(entries, groups, people, 'me')
    expect(rows.find((r) => r.group.id === 'gone')!.members.map((p) => p.id)).toEqual(['me'])
  })
})

describe('groupDebtRows', () => {
  it('names the debts, biggest first, and drops people who are gone', () => {
    const entries = [
      loan('a', '2026-11-01', 'me', 'p1', 500, 'g'),
      loan('b', '2026-11-01', 'p2', 'me', 900, 'g'),
      loan('c', '2026-11-01', 'ghost', 'me', 100, 'g'),
    ]
    const rows = groupDebtRows(entries, group('g', 1), people)
    expect(rows.map((r) => [r.from.id, r.to.id, r.amount])).toEqual([
      ['me', 'p2', 900],
      ['p1', 'me', 500],
    ])
  })

  it('uses the simplified debts when the group says so', () => {
    const entries = [
      loan('a', '2026-11-01', 'me', 'p1', 500, 'g'),
      loan('b', '2026-11-01', 'p1', 'p2', 500, 'g'),
    ]
    const plain = groupDebtRows(entries, group('g', 1), people)
    const simple = groupDebtRows(entries, group('g', 1, { simplify: true }), people)
    expect(plain).toHaveLength(2)
    expect(simple.map((r) => [r.from.id, r.to.id, r.amount])).toEqual([['p2', 'me', 500]])
  })
})

describe('groupEntries', () => {
  it('keeps only that group, newest first, and the last saved first on one day', () => {
    const entries = [
      loan('1', '2026-11-01', 'me', 'p1', 1, 'g'),
      loan('2', '2026-11-03', 'me', 'p1', 1, 'g'),
      loan('3', '2026-11-03', 'me', 'p1', 1, 'g'),
      loan('4', '2026-11-04', 'me', 'p1', 1, 'other'),
      loan('5', '2026-11-05', 'me', 'p1', 1),
    ]
    expect(groupEntries(entries, 'g').map((e) => e.id)).toEqual(['3', '2', '1'])
  })
})

describe('personGroupRows', () => {
  it('splits one person by group, biggest first, with no group as null', () => {
    const groups = [group('g', 1), group('h', 2)]
    const entries = [
      loan('1', '2026-11-01', 'me', 'p1', 300, 'g'),
      loan('2', '2026-11-01', 'p1', 'me', 800, 'h'),
      loan('3', '2026-11-01', 'me', 'p1', 100),
      loan('4', '2026-11-01', 'me', 'p1', 50, 'missing'),
      loan('5', '2026-11-01', 'p2', 'me', 70, 'g'),
    ]
    const rows = personGroupRows(entries, groups, 'me', 'p1')
    expect(rows.map((r) => [r.group?.id ?? null, r.net])).toEqual([
      ['h', -800],
      ['g', 300],
      [null, 150],
    ])
  })

  it('has nothing for someone with no debts', () => {
    expect(personGroupRows([], [group('g', 1)], 'me', 'p1')).toEqual([])
  })

  it('property: the rows add up to the person total, as the home screen shows it', () => {
    const groups = [group('g1', 1, { simplify: true }), group('g2', 2)]
    fc.assert(
      fc.property(anyEntries, fc.constantFrom(...PEOPLE.slice(1)), (entries: Entry[], personId) => {
        const grouped = entries.map((e, i) => ({ ...e, groupId: i % 3 === 0 ? 'g1' : i % 3 === 1 ? 'g2' : undefined }))
        const total = myBalances(grouped, groups, 'me').people.find((p) => p.personId === personId)?.net ?? 0
        const rows = personGroupRows(grouped, groups, 'me', personId)
        expect(rows.reduce((sum, r) => sum + r.net, 0)).toBe(total)
      }),
    )
  })
})
