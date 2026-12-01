// What the ยอดค้าง screen lists. Pure: the amounts come from the domain.
import { billStatuses } from '../../domain/billStatus'
import { myBalances } from '../../domain/ledger'
import { changeBetween } from '../../domain/reminder'
import type { Bill, Entry, Group, Person, PersonId, Satang } from '../../domain/types'
import { billHistory, billTotal } from '../settings/history'
import { msg } from '../../i18n'

export interface PersonRow {
  person: Person
  /** Positive: they owe me. Negative: I owe them. Never 0. */
  net: Satang
}

/** Everyone with something open, the biggest amount first. */
export function personRows(
  entries: readonly Entry[],
  groups: readonly Group[],
  people: readonly Person[],
  meId: PersonId,
): PersonRow[] {
  const byId = new Map(people.map((p) => [p.id, p]))
  return myBalances(entries, groups, meId)
    .people.filter((b) => b.net !== 0 && byId.has(b.personId))
    .map((b) => ({ person: byId.get(b.personId)!, net: b.net }))
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || (a.person.id < b.person.id ? -1 : 1))
}

export interface PersonEntry {
  entry: Entry
  /** Positive: it made them owe me more. Negative: less (or me owing them more). */
  change: Satang
}

/** Entries that moved money between me and this person, newest first. */
export function personEntries(entries: readonly Entry[], meId: PersonId, personId: PersonId): PersonEntry[] {
  return entries
    .map((entry, index) => ({ entry, index, change: changeBetween(entry, meId, personId) }))
    .filter((e) => e.change !== 0)
    .sort((a, b) => (a.entry.date === b.entry.date ? b.index - a.index : a.entry.date < b.entry.date ? 1 : -1))
    .map(({ entry, change }) => ({ entry, change }))
}

export interface BillRowPerson {
  person: Person
  /** What this bill made them owe me; negative: what I owed them. */
  owed: Satang
  /** Still open; 0 means cleared. Same sign rule. */
  open: Satang
  /** Cleared by money the other way, not by a payment. */
  netted: boolean
}

export interface BillRow {
  bill: Bill
  total: Satang
  people: BillRowPerson[]
}

/** Bills newest first. `settled` are the ones where nobody has anything open. */
export function billRows(
  entries: readonly Entry[],
  people: readonly Person[],
  meId: PersonId,
): { open: BillRow[]; settled: BillRow[] } {
  const byId = new Map(people.map((p) => [p.id, p]))
  const statuses = billStatuses(entries, meId)
  const open: BillRow[] = []
  const settled: BillRow[] = []
  for (const bill of billHistory(entries)) {
    const rowPeople = (statuses.get(bill.id) ?? [])
      .filter((s) => byId.has(s.personId))
      .map((s) => ({ person: byId.get(s.personId)!, owed: s.owed, open: s.open, netted: s.netted }))
    if (rowPeople.length === 0) continue
    const row = { bill, total: billTotal(bill), people: rowPeople }
    ;(rowPeople.every((p) => p.open === 0) ? settled : open).push(row)
  }
  return { open, settled }
}

/** Sums for the two big numbers, from the rows. */
export function totals(rows: readonly PersonRow[]): { owedToMe: Satang; iOwe: Satang } {
  return {
    owedToMe: rows.reduce((sum, r) => sum + Math.max(r.net, 0), 0),
    iOwe: rows.reduce((sum, r) => sum + Math.max(-r.net, 0), 0),
  }
}

/** The name an entry goes by in lists. */
export function entryLabel(entry: Entry, entries: readonly Entry[]): string {
  switch (entry.kind) {
    case 'bill':
      return entry.title.trim() || msg().untitledBill
    case 'loan':
      return entry.note?.trim() ? msg().entries.loan(entry.note.trim()) : msg().entries.loanPlain
    case 'repay': {
      const bill = entry.billId === undefined ? undefined : entries.find((e) => e.kind === 'bill' && e.id === entry.billId)
      return bill?.kind === 'bill'
        ? msg().entries.repayFor(bill.title.trim() || msg().untitledBill)
        : msg().entries.repayPlain
    }
  }
}
