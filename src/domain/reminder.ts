// "คัดลอกข้อความทวง": the text sent to a friend who owes me.
import { entryDebts } from './ledger'
import { formatBaht } from './money'
import type { Entry, PersonId, Satang } from './types'

export interface ReminderLine {
  entry: Entry
  /** Positive: this entry made them owe me more. */
  change: Satang
}

/** What one entry did to the debt between me and this person. */
function changeOf(entry: Entry, meId: PersonId, personId: PersonId): Satang {
  return entryDebts(entry).reduce((sum, { from, to, amount }) => {
    if (from === personId && to === meId) return sum + amount
    if (from === meId && to === personId) return sum - amount
    return sum
  }, 0)
}

/**
 * The entries behind what this person owes me now: everything since the debt
 * between us was last at zero, oldest first. When the debt changed direction
 * inside an entry, only the part after zero is counted.
 *
 * Returns nothing when the lines would not add up to `net` (for example when a
 * group's debts are simplified), so the text never shows sums that disagree.
 */
export function reminderLines(
  entries: readonly Entry[],
  meId: PersonId,
  personId: PersonId,
  net: Satang,
): ReminderLine[] {
  const ordered = entries
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => (a.entry.date < b.entry.date ? -1 : a.entry.date > b.entry.date ? 1 : a.index - b.index))

  let lines: ReminderLine[] = []
  let running = 0
  for (const { entry } of ordered) {
    const change = changeOf(entry, meId, personId)
    if (change === 0) continue
    const before = running
    running += change
    if (running === 0) lines = []
    else if (before !== 0 && Math.sign(before) !== Math.sign(running)) lines = [{ entry, change: running }]
    else lines.push({ entry, change })
  }
  return running === net ? lines : []
}

export interface ReminderInput {
  name: string
  /** What they owe me. Must be positive. */
  amount: Satang
  lines: readonly ReminderLine[]
  promptPayId?: string
  formatDate: (date: string) => string
}

function label(entry: Entry): string {
  switch (entry.kind) {
    case 'bill':
      return entry.title.trim() || 'บิล'
    case 'loan':
      return entry.note?.trim() ? `ยืม ${entry.note.trim()}` : 'ยืมเงิน'
    case 'repay':
      return 'คืนแล้ว'
  }
}

export function reminderText({ name, amount, lines, promptPayId, formatDate }: ReminderInput): string {
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new RangeError(`nothing to remind about: ${amount}`)
  return [
    `${name} ค้างเรา ${formatBaht(amount)} นะ`,
    ...lines.map(({ entry, change }) => `- ${label(entry)} ${formatDate(entry.date)} ${formatBaht(change)}`),
    ...(promptPayId ? [`โอนพร้อมเพย์ ${promptPayId} ได้เลย`] : []),
  ].join('\n')
}
