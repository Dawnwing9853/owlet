import { isCalendarDate } from '../domain/date'
import { dateLocale } from '../i18n'

const formatters = new Map<string, Intl.DateTimeFormat>()

/**
 * `2026-11-27` → `27 พ.ย. 2026` in Thai, `27 Nov 2026` in English. Christian Era
 * year in both, like the date field. Anything else is returned unchanged.
 */
export function formatDate(date: string): string {
  if (!isCalendarDate(date)) return date
  const locale = dateLocale()
  let formatter = formatters.get(locale)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
    formatters.set(locale, formatter)
  }
  const [year, month, day] = date.split('-').map(Number)
  return formatter.format(new Date(year!, month! - 1, day))
}
