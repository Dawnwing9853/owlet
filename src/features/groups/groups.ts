// What the กลุ่ม screens list. Pure: the amounts come from the domain.
import { groupDebts, myBalances } from '../../domain/ledger'
import type { Debt } from '../../domain/ledger'
import type { Entry, Group, Person, PersonId, Satang } from '../../domain/types'

export interface GroupRow {
  group: Group
  members: Person[]
  /** What others owe me inside this group, and what I owe, from its debts. */
  owedToMe: Satang
  iOwe: Satang
  /** Nobody owes anybody in this group. */
  settled: boolean
}

/** Groups in the order made, newest first; archived ones come last. */
export function groupRows(
  entries: readonly Entry[],
  groups: readonly Group[],
  people: readonly Person[],
  meId: PersonId,
): GroupRow[] {
  const byId = new Map(people.map((p) => [p.id, p]))
  const rows = groups.map((group) => {
    const debts = groupDebts(entries, group)
    return {
      group,
      members: group.memberIds.flatMap((id) => byId.get(id) ?? []),
      owedToMe: debts.filter((d) => d.to === meId).reduce((sum, d) => sum + d.amount, 0),
      iOwe: debts.filter((d) => d.from === meId).reduce((sum, d) => sum + d.amount, 0),
      settled: debts.length === 0,
    }
  })
  const rank = (row: GroupRow) => (row.group.archived ? 1 : 0)
  return rows.sort((a, b) => rank(a) - rank(b) || b.group.createdAt - a.group.createdAt)
}

export interface NamedDebt {
  from: Person
  to: Person
  amount: Satang
}

/** The debts inside one group, as shown (simplified when the group says so). */
export function groupDebtRows(entries: readonly Entry[], group: Group, people: readonly Person[]): NamedDebt[] {
  const byId = new Map(people.map((p) => [p.id, p]))
  return groupDebts(entries, group)
    .flatMap((d: Debt) => {
      const from = byId.get(d.from)
      const to = byId.get(d.to)
      return from && to ? [{ from, to, amount: d.amount }] : []
    })
    .sort((a, b) => b.amount - a.amount || (a.from.id < b.from.id ? -1 : 1))
}

/** Everything filed in this group, newest first. Same-day entries: last saved first. */
export function groupEntries(entries: readonly Entry[], groupId: string): Entry[] {
  return entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.groupId === groupId)
    .sort((a, b) => (a.entry.date === b.entry.date ? b.index - a.index : a.entry.date < b.entry.date ? 1 : -1))
    .map(({ entry }) => entry)
}

export interface PersonGroupRow {
  /** null = ไม่มีกลุ่ม (also entries whose group no longer exists). */
  group: Group | null
  /** Positive: they owe me. Negative: I owe them. Never 0. */
  net: Satang
}

/** One person's balance split by group, the same numbers as their total. */
export function personGroupRows(
  entries: readonly Entry[],
  groups: readonly Group[],
  meId: PersonId,
  personId: PersonId,
): PersonGroupRow[] {
  const byId = new Map(groups.map((g) => [g.id, g]))
  const found = myBalances(entries, groups, meId).people.find((p) => p.personId === personId)
  return (found?.byGroup ?? [])
    .filter((row) => row.net !== 0)
    .map((row) => ({ group: row.groupId === null ? null : (byId.get(row.groupId) ?? null), net: row.net }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net))
}
