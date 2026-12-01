import { describe, expect, it } from 'vitest'
import { billStatuses } from './billStatus'
import type { Bill, Repay } from './types'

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

const repay = (id: string, fromId: string, toId: string, amount: number, billId?: string): Repay => ({
  kind: 'repay',
  id,
  date: '2026-11-30',
  fromId,
  toId,
  amount,
  ...(billId === undefined ? {} : { billId }),
})

describe('billStatuses', () => {
  const b1 = bill('b1', '2026-11-01', { me: 900 }, { me: 300, p1: 300, p2: 300 })
  const b2 = bill('b2', '2026-11-02', { me: 400 }, { me: 200, p2: 200 })

  it('lists each friend a bill left owing me, all still open', () => {
    expect(billStatuses([b1, b2], 'me')).toEqual(
      new Map([
        [
          'b1',
          [
            { personId: 'p1', owed: 300, open: 300, netted: false },
            { personId: 'p2', owed: 300, open: 300, netted: false },
          ],
        ],
        ['b2', [{ personId: 'p2', owed: 200, open: 200, netted: false }]],
      ]),
    )
  })

  it('shows a bill paid by a linked repayment as paid, leaving the older bill open', () => {
    const status = billStatuses([b1, b2, repay('r', 'p2', 'me', 200, 'b2')], 'me')
    expect(status.get('b2')).toEqual([{ personId: 'p2', owed: 200, open: 0, netted: false }])
    expect(status.get('b1')![1]).toEqual({ personId: 'p2', owed: 300, open: 300, netted: false })
  })

  it('clears the oldest bill first with a repayment from the person page', () => {
    const status = billStatuses([b1, b2, repay('r', 'p2', 'me', 350)], 'me')
    expect(status.get('b1')![1]).toEqual({ personId: 'p2', owed: 300, open: 0, netted: false })
    expect(status.get('b2')).toEqual([{ personId: 'p2', owed: 200, open: 150, netted: false }])
  })

  it('shows what I owe for a bill a friend paid, and leaves out friends with nothing in it', () => {
    const paidByFriend = bill('b3', '2026-11-03', { p1: 600 }, { me: 300, p1: 300 })
    const nothing = bill('b4', '2026-11-04', { me: 100 }, { me: 100 })
    const status = billStatuses([paidByFriend, nothing], 'me')
    expect(status.get('b3')).toEqual([{ personId: 'p1', owed: -300, open: -300, netted: false }])
    expect(status.get('b4')).toEqual([])
  })

  it('marks a bill as netted when money from them cancels it, not when they paid', () => {
    const theyLent = { kind: 'loan', id: 'l', date: '2026-11-05', lenderId: 'p1', borrowerId: 'me', amount: 300 } as const
    expect(billStatuses([b1, theyLent], 'me').get('b1')![0]).toEqual({ personId: 'p1', owed: 300, open: 0, netted: true })
    const paid = billStatuses([b1, repay('r', 'p1', 'me', 300, 'b1')], 'me').get('b1')![0]
    expect(paid).toEqual({ personId: 'p1', owed: 300, open: 0, netted: false })
  })

  it('does not call a bill netted while something is still open on it', () => {
    const theyLent = { kind: 'loan', id: 'l', date: '2026-11-05', lenderId: 'p1', borrowerId: 'me', amount: 100 } as const
    expect(billStatuses([b1, theyLent], 'me').get('b1')![0]).toMatchObject({ open: 200, netted: false })
  })

  it('ignores loans and repayments that are not bills', () => {
    expect(billStatuses([repay('r', 'p1', 'me', 100)], 'me')).toEqual(new Map())
  })
})
