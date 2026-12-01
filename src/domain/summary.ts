// สรุปเดือน: what happened to my money in one month.
import { entriesByGroup } from './ledger'
import type { Entry, Group, PersonId, Satang } from './types'

export interface MonthFigures {
  /** ส่วนที่เรากินจริง: my `owed` in bills. */
  myShare: Satang
  /** เงินที่ควักออกไป: what I paid in bills, plus money I lent. */
  cashOut: Satang
  /** ให้ยืม */
  lent: Satang
  /** ได้คืน: repayments made to me. */
  repaidToMe: Satang
}

export interface MonthSummary {
  month: string
  totals: MonthFigures
  /** Only groups with a non-zero figure. null = ไม่มีกลุ่ม, listed last. */
  byGroup: ({ groupId: string | null } & MonthFigures)[]
}

function figuresFor(entries: readonly Entry[], meId: PersonId): MonthFigures {
  const figures: MonthFigures = { myShare: 0, cashOut: 0, lent: 0, repaidToMe: 0 }
  for (const entry of entries) {
    switch (entry.kind) {
      case 'bill':
        figures.myShare += entry.owed[meId] ?? 0
        figures.cashOut += entry.payers[meId] ?? 0
        break
      case 'loan':
        if (entry.lenderId === meId && entry.borrowerId !== meId) {
          figures.lent += entry.amount
          figures.cashOut += entry.amount
        }
        break
      case 'repay':
        if (entry.toId === meId && entry.fromId !== meId) figures.repaidToMe += entry.amount
        break
    }
  }
  return figures
}

/** `month` is `YYYY-MM`. */
export function monthSummary(
  entries: readonly Entry[],
  groups: readonly Group[],
  meId: PersonId,
  month: string,
): MonthSummary {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new RangeError(`invalid month: ${month}`)
  const inMonth = entries.filter((e) => e.date.startsWith(`${month}-`))
  return {
    month,
    totals: figuresFor(inMonth, meId),
    byGroup: entriesByGroup(inMonth, groups)
      .map(({ groupId, entries: list }) => ({ groupId, ...figuresFor(list, meId) }))
      .filter((g) => g.myShare || g.cashOut || g.lent || g.repaidToMe),
  }
}

/** The month before or after `month` (`YYYY-MM`). `delta` is a whole number of months. */
export function shiftMonth(month: string, delta: number): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new RangeError(`invalid month: ${month}`)
  const index = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5)) - 1) + delta
  const year = Math.floor(index / 12)
  return `${String(year).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** True when there is nothing to show for the month. */
export const isEmptyMonth = (summary: MonthSummary): boolean => summary.byGroup.length === 0
