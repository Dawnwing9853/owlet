import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { debtsByGroup, myBalances } from './ledger'
import { planRepayment, type RepayPart } from './repay'
import { entries as anyEntries, groups as anyGroups, PEOPLE } from './testing/arbitraries'
import type { Entry, Group, Loan, Repay } from './types'

const loan = (lenderId: string, borrowerId: string, amount: number, date: string, groupId?: string): Loan => ({
  kind: 'loan',
  id: `loan-${lenderId}-${borrowerId}-${amount}-${date}`,
  date,
  lenderId,
  borrowerId,
  amount,
  ...(groupId === undefined ? {} : { groupId }),
})

const group = (id: string, simplify = false): Group => ({ id, name: id, memberIds: [], createdAt: 0, simplify })

// Simplified groups are left out: after a repayment the greedy simplification can
// route a group's debts differently, so the pair may not end at zero. P4 decides
// how repaying works there (see docs/SPEC.md, Notes for later phases).
const plainGroups = anyGroups.map((list) => list.map((g) => ({ ...g, simplify: false })))

const asRepays = (parts: RepayPart[], date = '2026-12-31'): Repay[] =>
  parts.map((part, i) => ({ kind: 'repay', id: `r${i}`, date, ...part }))

function plan(entries: Entry[], groups: Group[], personId: string, amount: number) {
  return planRepayment(entries, groups, 'me', personId, amount)
}

describe('planRepayment', () => {
  it('files a repayment with no groups as one Repay from them to me', () => {
    const entries = [loan('me', 'p1', 50000, '2026-11-01')]
    expect(plan(entries, [], 'p1', 20000)).toEqual({
      ok: true,
      parts: [{ fromId: 'p1', toId: 'me', amount: 20000 }],
    })
  })

  it('runs from me to them when I owe them', () => {
    const entries = [loan('p1', 'me', 30000, '2026-11-01')]
    expect(plan(entries, [], 'p1', 30000)).toEqual({
      ok: true,
      parts: [{ fromId: 'me', toId: 'p1', amount: 30000 }],
    })
  })

  it('refuses when nothing is open', () => {
    expect(plan([], [], 'p1', 100)).toEqual({ ok: false, reason: 'nothing-owed', max: 0 })
    const settled = [loan('me', 'p1', 100, '2026-11-01'), loan('p1', 'me', 100, '2026-11-02')]
    expect(plan(settled, [], 'p1', 100)).toEqual({ ok: false, reason: 'nothing-owed', max: 0 })
  })

  it('refuses zero, negative and non-integer amounts', () => {
    const entries = [loan('me', 'p1', 500, '2026-11-01')]
    for (const amount of [0, -1, 1.5, Number.NaN]) {
      expect(plan(entries, [], 'p1', amount)).toEqual({ ok: false, reason: 'not-positive', max: 500 })
    }
  })

  it('allows paying more than is owed: the rest turns the debt around', () => {
    const entries = [loan('me', 'p1', 20000, '2026-11-01')]
    const result = plan(entries, [], 'p1', 25000)
    expect(result).toEqual({ ok: true, parts: [{ fromId: 'p1', toId: 'me', amount: 25000 }] })
    if (!result.ok) return
    const after = myBalances([...entries, ...asRepays(result.parts)], [], 'me')
    expect(after.people).toEqual([{ personId: 'p1', net: -5000, byGroup: [{ groupId: null, net: -5000 }] }])
  })

  it('files the extra with no group, after the groups are cleared', () => {
    const groups = [group('g1')]
    const entries = [loan('me', 'p1', 1000, '2026-11-01', 'g1')]
    expect(plan(entries, groups, 'p1', 1500)).toEqual({
      ok: true,
      parts: [
        { fromId: 'p1', toId: 'me', amount: 1000, groupId: 'g1' },
        { fromId: 'p1', toId: 'me', amount: 500 },
      ],
    })
  })

  it('adds the extra to the no-group part when there is one', () => {
    const groups = [group('g1')]
    const entries = [loan('me', 'p1', 1000, '2026-11-01', 'g1'), loan('me', 'p1', 300, '2026-11-02')]
    expect(plan(entries, groups, 'p1', 1500)).toEqual({
      ok: true,
      parts: [
        { fromId: 'p1', toId: 'me', amount: 1000, groupId: 'g1' },
        { fromId: 'p1', toId: 'me', amount: 500 },
      ],
    })
  })

  it('clears the group with the oldest debt first', () => {
    const groups = [group('g1'), group('g2')]
    const entries = [
      loan('me', 'p1', 1000, '2026-11-10', 'g1'),
      loan('me', 'p1', 2000, '2026-11-03', 'g2'),
      loan('me', 'p1', 4000, '2026-11-05'),
    ]
    expect(plan(entries, groups, 'p1', 6500)).toEqual({
      ok: true,
      parts: [
        { fromId: 'p1', toId: 'me', amount: 2000, groupId: 'g2' },
        { fromId: 'p1', toId: 'me', amount: 4000 },
        { fromId: 'p1', toId: 'me', amount: 500, groupId: 'g1' },
      ],
    })
  })

  it('keeps the ledger order when groups start on the same day', () => {
    const groups = [group('g1'), group('g2')]
    const entries = [loan('me', 'p1', 1000, '2026-11-01'), loan('me', 'p1', 1000, '2026-11-01', 'g2'), loan('me', 'p1', 1000, '2026-11-01', 'g1')]
    const result = plan(entries, groups, 'p1', 3000)
    expect(result.ok && result.parts.map((p) => p.groupId)).toEqual(['g1', 'g2', undefined])
  })

  it('leaves a group where the debt runs the other way alone', () => {
    const groups = [group('g1'), group('g2')]
    const entries = [loan('me', 'p1', 30000, '2026-11-01', 'g1'), loan('p1', 'me', 10000, '2026-11-02', 'g2')]
    expect(plan(entries, groups, 'p1', 20000)).toEqual({
      ok: true,
      parts: [{ fromId: 'p1', toId: 'me', amount: 20000, groupId: 'g1' }],
    })
  })

  it('counts an unknown group as no group, and files there without a groupId', () => {
    const entries = [loan('me', 'p1', 700, '2026-11-01', 'gone')]
    expect(plan(entries, [], 'p1', 700)).toEqual({ ok: true, parts: [{ fromId: 'p1', toId: 'me', amount: 700 }] })
  })

  it('follows a simplified group, where they owe me without ever dealing with me there', () => {
    // g1: p1 owes p2 and p2 owes me. Simplified, p1 pays me directly.
    const groups = [group('g1', true)]
    const entries: Entry[] = [
      loan('p2', 'p1', 500, '2026-11-09', 'g1'),
      loan('me', 'p2', 500, '2026-11-08', 'g1'),
      loan('me', 'p1', 500, '2026-11-01'),
    ]
    const debts = debtsByGroup(entries, groups)
    expect(debts[0]!.debts).toEqual([{ from: 'p1', to: 'me', amount: 500 }])
    expect(plan(entries, groups, 'p1', 1000)).toEqual({
      ok: true,
      parts: [
        { fromId: 'p1', toId: 'me', amount: 500 },
        { fromId: 'p1', toId: 'me', amount: 500, groupId: 'g1' },
      ],
    })
  })

  it('property: without simplified groups, repaying the full amount leaves nothing open between us, in any group', () => {
    fc.assert(
      fc.property(anyEntries, plainGroups, fc.constantFrom(...PEOPLE.slice(1)), (entries, groups, personId) => {
        const before = myBalances(entries, groups, 'me').people.find((p) => p.personId === personId)
        const result = plan(entries, groups, personId, Math.abs(before?.net ?? 0))
        if (!before || before.net === 0) {
          expect(result).toMatchObject({ ok: false, reason: 'nothing-owed' })
          return
        }
        if (!result.ok) throw new Error(result.reason)
        const after = myBalances([...entries, ...asRepays(result.parts)], groups, 'me')
        expect(after.people.find((p) => p.personId === personId)?.net ?? 0).toBe(0)
        expect(result.parts.reduce((sum, p) => sum + p.amount, 0)).toBe(Math.abs(before.net))
      }),
    )
  })

  it('property: without simplified groups, a partial repayment lowers the overall amount by exactly that much and never flips a group', () => {
    fc.assert(
      fc.property(
        anyEntries,
        plainGroups,
        fc.constantFrom(...PEOPLE.slice(1)),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (entries, groups, personId, fraction) => {
          const net = myBalances(entries, groups, 'me').people.find((p) => p.personId === personId)?.net ?? 0
          const amount = Math.max(1, Math.floor(Math.abs(net) * fraction))
          const result = plan(entries, groups, personId, amount)
          if (!result.ok) {
            expect(net).toBe(0)
            return
          }
          const after = myBalances([...entries, ...asRepays(result.parts)], groups, 'me')
          const afterNet = after.people.find((p) => p.personId === personId)?.net ?? 0
          expect(Math.abs(afterNet)).toBe(Math.abs(net) - amount)
          const beforeGroups = myBalances(entries, groups, 'me').people.find((p) => p.personId === personId)!.byGroup
          const afterPerson = after.people.find((p) => p.personId === personId)
          for (const g of afterPerson?.byGroup ?? []) {
            const old = beforeGroups.find((b) => b.groupId === g.groupId)?.net ?? 0
            expect(Math.sign(g.net) === Math.sign(old) || g.net === 0).toBe(true)
            expect(Math.abs(g.net)).toBeLessThanOrEqual(Math.abs(old))
          }
        },
      ),
    )
  })

  it('property: without simplified groups, paying extra turns the overall amount around by exactly the extra', () => {
    fc.assert(
      fc.property(
        anyEntries,
        plainGroups,
        fc.constantFrom(...PEOPLE.slice(1)),
        fc.integer({ min: 1, max: 100_000 }),
        (entries, groups, personId, extra) => {
          const net = myBalances(entries, groups, 'me').people.find((p) => p.personId === personId)?.net ?? 0
          fc.pre(net !== 0)
          const result = plan(entries, groups, personId, Math.abs(net) + extra)
          if (!result.ok) throw new Error(result.reason)
          const after = myBalances([...entries, ...asRepays(result.parts)], groups, 'me')
          expect(after.people.find((p) => p.personId === personId)?.net).toBe(-Math.sign(net) * extra)
        },
      ),
    )
  })
})
