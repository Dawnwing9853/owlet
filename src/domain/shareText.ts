// The text a bill is shared as, and the LINE link that carries it.
import { formatBaht } from './money'
import type { Bill, Person } from './types'
import { msg, personName } from '../i18n'

/**
 * Title and date, the total, each person's share and my PromptPay. Everyone in
 * the bill is listed with what they owe for it, whoever paid. `dateText` is
 * already in the reader's format.
 */
export function billShareText(bill: Bill, people: readonly Person[], dateText: string, promptPayId?: string): string {
  const t = msg()
  const shares = people
    .filter((person) => (bill.owed[person.id] ?? 0) > 0)
    .map((person) => `${personName(person)} ${formatBaht(bill.owed[person.id]!)}`)
  const total = Object.values(bill.owed).reduce((a, b) => a + b, 0)
  return [
    `${bill.title.trim() || t.untitledBill} · ${dateText}`,
    `${t.receipt.total} ${formatBaht(total)}`,
    ...shares,
    ...(promptPayId ? [t.reminder.promptPay(promptPayId)] : []),
  ].join('\n')
}

/** LINE's own link for sending text. It opens the chat picker on a phone. */
export const lineShareUrl = (text: string): string => `https://line.me/R/msg/text/?${encodeURIComponent(text)}`
