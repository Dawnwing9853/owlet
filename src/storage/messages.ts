// Text for records that were set aside, in the current language.
import { msg } from '../i18n'
import type { Quarantined } from './parse'

function field(raw: unknown, key: string): string | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const value = (raw as Record<string, unknown>)[key]
  return typeof value === 'string' && value !== '' ? value : undefined
}

export interface QuarantineNotice {
  message: string
  details: string[]
}

/** What the permanent banner says, wherever money is shown. Null means no banner. */
export function quarantineNotice(
  quarantine: readonly Quarantined[],
  formatDate?: (date: string) => string,
): QuarantineNotice | null {
  if (quarantine.length === 0) return null
  return {
    message: msg().quarantine.summary(quarantine.length),
    details: quarantine.map((record) => describeRecord(record, formatDate)),
  }
}

/** One line naming the record and what is wrong with it. */
export const describeQuarantined = (record: Quarantined): string => describeRecord(record)

/** The same, with the date written the way the screen writes dates. */
export const describeQuarantinedOn = (record: Quarantined, formatDate: (date: string) => string): string =>
  describeRecord(record, formatDate)

function describeRecord(
  { collection, raw, problems }: Quarantined,
  formatDate: (date: string) => string = (date) => date,
): string {
  const { kinds, collections, problems: problemText } = msg().quarantine
  const kindOf = field(raw, 'kind') ?? ''
  const kind = Object.hasOwn(kinds, kindOf) ? kinds[kindOf as keyof typeof kinds] : collections[collection]
  const name = field(raw, 'title') ?? field(raw, 'name')
  const date = field(raw, 'date')
  const label = [kind, name ? `“${name}”` : undefined, date && formatDate(date)].filter(Boolean).join(' ')
  const reasons = (problems.length > 0 ? problems : (['shape'] as const)).map((p) => problemText[p])
  return `${label}: ${reasons.join(', ')}`
}
