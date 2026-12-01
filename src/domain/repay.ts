// Filing a repayment recorded from a person's page. See docs/SPEC.md, Ledger.
import { debtsByGroup, entriesByGroup, entryPersonIds, myBalances } from './ledger'
import type { Entry, Group, PersonId, Satang } from './types'

/** One Repay to write, without id, date or note. */
export interface RepayPart {
  fromId: PersonId
  toId: PersonId
  amount: Satang
  /** Missing = ไม่มีกลุ่ม. */
  groupId?: string
}

export type RepayPlan =
  | { ok: true; parts: RepayPart[] }
  /** `max` is what is still open between us, 0 when nothing is. */
  | { ok: false; reason: 'nothing-owed' | 'not-positive'; max: Satang }

/**
 * Splits a repayment between me and one person into one Repay per group.
 *
 * - Up to the overall amount between us, it goes only to groups whose debt runs the same way as the payment, so
 *   `ได้คืน` in สรุปเดือน is the money that really changed hands. A group where
 *   the debt runs the other way is left as it is.
 * - The oldest debt is cleared first: groups are taken in order of their
 *   earliest entry with this person. Ties keep the ledger's group order.
 * - Paying more is allowed (owner's choice): the rest is filed with no group,
 *   so the debt between us turns around by that much.
 */
export function planRepayment(
  entries: readonly Entry[],
  groups: readonly Group[],
  meId: PersonId,
  personId: PersonId,
  amount: Satang,
): RepayPlan {
  const net = myBalances(entries, groups, meId).people.find((p) => p.personId === personId)?.net ?? 0
  const max = Math.abs(net)
  if (net === 0) return { ok: false, reason: 'nothing-owed', max }
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: 'not-positive', max }

  // net > 0: they owe me, so the money goes from them to me.
  const [fromId, toId] = net > 0 ? [personId, meId] : [meId, personId]

  const buckets = new Map(entriesByGroup(entries, groups).map((b) => [b.groupId, b.entries]))
  // A group where we owe each other something always has an entry with them in it.
  const firstDate = (groupId: string | null) =>
    buckets
      .get(groupId)!
      .filter((e) => entryPersonIds(e).includes(personId))
      .map((e) => e.date)
      .sort()[0]!

  const open = debtsByGroup(entries, groups)
    .map(({ groupId, debts }) => ({
      groupId,
      owed: debts.find((d) => d.from === fromId && d.to === toId)?.amount ?? 0,
    }))
    .filter((g) => g.owed > 0)
    // Stable sort: equal dates keep the ledger's order.
    .sort((a, b) => compare(firstDate(a.groupId), firstDate(b.groupId)))

  const parts: RepayPart[] = []
  let left = amount
  for (const { groupId, owed } of open) {
    if (left === 0) break
    const part = Math.min(left, owed)
    left -= part
    parts.push(groupId === null ? { fromId, toId, amount: part } : { fromId, toId, amount: part, groupId })
  }
  if (left > 0) {
    const ungrouped = parts.find((p) => p.groupId === undefined)
    if (ungrouped) ungrouped.amount += left
    else parts.push({ fromId, toId, amount: left })
  }
  return { ok: true, parts }
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}
