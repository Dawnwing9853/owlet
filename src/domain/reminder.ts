// What is still open between me and one person, entry by entry, and the
// "คัดลอกข้อความทวง" text built from it.
import { entryDebts } from './ledger'
import { formatBaht } from './money'
import type { Entry, PersonId, Satang } from './types'
import { msg } from '../i18n'

export interface OpenEntry {
  entry: Entry
  /** Positive: they still owe me this much for it. Negative: I still owe them. */
  open: Satang
}

/** What one entry did to the debt between me and this person. Positive: they owe me more. */
export function changeBetween(entry: Entry, meId: PersonId, personId: PersonId): Satang {
  return entryDebts(entry).reduce((sum, { from, to, amount }) => {
    if (from === personId && to === meId) return sum + amount
    if (from === meId && to === personId) return sum - amount
    return sum
  }, 0)
}

/**
 * Each entry's part of the debt between me and this person that is still open.
 *
 * 1. A repayment linked to a bill (`billId`) pays that bill first. If the bill
 *    is gone, it counts like any other repayment.
 * 2. Everything left is matched oldest first: money going one way clears the
 *    oldest open amounts going the other way.
 *
 * Group simplification is not applied here: these are the plain amounts
 * between the two of us. Entries that end fully cleared are left out. The
 * open amounts always add up to the plain debt between us.
 */
export function openEntries(entries: readonly Entry[], meId: PersonId, personId: PersonId): OpenEntry[] {
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : a.index - b.index))
    .map(({ entry }) => entry)

  const change = new Map<Entry, Satang>()
  const bills = new Map(ordered.filter((e) => e.kind === 'bill').map((e) => [e.id, e]))
  for (const entry of ordered) {
    const amount = changeBetween(entry, meId, personId)
    if (amount === 0) continue
    const bill = entry.kind === 'repay' && entry.billId !== undefined ? bills.get(entry.billId) : undefined
    const target = bill ?? entry
    change.set(target, (change.get(target) ?? 0) + amount)
  }

  // One queue of open amounts, all with the same sign, oldest first.
  const queue: OpenEntry[] = []
  for (const entry of ordered) {
    let amount = change.get(entry) ?? 0
    while (amount !== 0 && queue.length > 0 && Math.sign(queue[0]!.open) !== Math.sign(amount)) {
      const head = queue[0]!
      const used = Math.min(Math.abs(head.open), Math.abs(amount)) * Math.sign(amount)
      head.open += used
      amount -= used
      if (head.open === 0) queue.shift()
    }
    if (amount !== 0) queue.push({ entry, open: amount })
  }
  return queue
}

export interface ReminderInput {
  name: string
  /** What they owe me. Must be positive. */
  amount: Satang
  /** From `openEntries`. Left out of the text unless they add up to `amount`. */
  lines: readonly OpenEntry[]
  promptPayId?: string
  formatDate: (date: string) => string
}

function label(entry: Entry): string {
  switch (entry.kind) {
    case 'bill':
      return entry.title.trim() || msg().billWord
    case 'loan':
      return entry.note?.trim() ? msg().entries.loan(entry.note.trim()) : msg().entries.loanPlain
    case 'repay':
      return msg().entries.repaidShort
  }
}

export function reminderText({ name, amount, lines, promptPayId, formatDate }: ReminderInput): string {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError(`nothing to remind about: ${amount}`)
  // With simplified groups the plain amounts can differ from the total shown.
  const shown = lines.reduce((sum, l) => sum + l.open, 0) === amount ? lines : []
  return [
    msg().reminder.owes(name, formatBaht(amount)),
    ...shown.map(({ entry, open }) => `- ${label(entry)} ${formatDate(entry.date)} ${formatBaht(open)}`),
    ...(promptPayId ? [msg().reminder.promptPay(promptPayId)] : []),
  ].join('\n')
}
