// แท็บรายบิล: who still owes what for each bill.
import { changeBetween, openEntries } from './reminder'
import type { Bill, Entry, PersonId, Satang } from './types'

export interface BillPersonStatus {
  personId: PersonId
  /** What this bill made them owe me. Negative: what I owed them. */
  owed: Satang
  /** What is still open for this bill, same sign rule. 0 means cleared. */
  open: Satang
  /**
   * Cleared only because money going the other way cancelled it out: it would
   * be cleared even if no repayment had ever been recorded.
   */
  netted: boolean
}

/**
 * For every bill, each friend the bill left owing me or owed by me, with what
 * is still open (`openEntries`). Friends come in id order.
 */
export function billStatuses(entries: readonly Entry[], meId: PersonId): Map<string, BillPersonStatus[]> {
  const bills = entries.filter((e): e is Bill => e.kind === 'bill')
  const friends = [...new Set(bills.flatMap((b) => Object.keys(b.owed).concat(Object.keys(b.payers))))]
    .filter((id) => id !== meId)
    .sort()

  const withoutRepayments = entries.filter((e) => e.kind !== 'repay')
  const result = new Map<string, BillPersonStatus[]>(bills.map((b) => [b.id, []]))
  for (const personId of friends) {
    const open = new Map(openEntries(entries, meId, personId).map((o) => [o.entry, o.open]))
    const openBeforePaying = new Map(openEntries(withoutRepayments, meId, personId).map((o) => [o.entry, o.open]))
    for (const bill of bills) {
      const owed = changeBetween(bill, meId, personId)
      if (owed === 0) continue
      const left = open.get(bill) ?? 0
      result.get(bill.id)!.push({ personId, owed, open: left, netted: left === 0 && !openBeforePaying.has(bill) })
    }
  }
  return result
}
