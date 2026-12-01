// แท็บรายบิล: who still owes what for each bill.
import { changeBetween, openEntries } from './reminder'
import type { Bill, Entry, PersonId, Satang } from './types'

export interface BillPersonStatus {
  personId: PersonId
  /** What this bill made them owe me. Negative: what I owed them. */
  owed: Satang
  /** What is still open for this bill, same sign rule. 0 means paid. */
  open: Satang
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

  const result = new Map<string, BillPersonStatus[]>(bills.map((b) => [b.id, []]))
  for (const personId of friends) {
    const open = new Map(openEntries(entries, meId, personId).map((o) => [o.entry, o.open]))
    for (const bill of bills) {
      const owed = changeBetween(bill, meId, personId)
      if (owed !== 0) result.get(bill.id)!.push({ personId, owed, open: open.get(bill) ?? 0 })
    }
  }
  return result
}
