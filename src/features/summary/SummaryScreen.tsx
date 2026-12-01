import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { toLocalDate } from '../../domain/date'
import { formatBaht } from '../../domain/money'
import { isEmptyMonth, monthSummary, shiftMonth, type MonthFigures } from '../../domain/summary'
import type { AppData } from '../../storage/parse'
import { formatMonth } from '../../ui/format'
import { useT } from '../../i18n'

/** Shares a bar may take of the track. A figure that exists is never invisible. */
const MIN_BAR = 2

type FigureKey = keyof MonthFigures

/** The four figures, in the order they are read, each with the colour of its bar. */
const FIGURES: readonly { key: FigureKey; bar: string }[] = [
  { key: 'myShare', bar: 'bg-primary' },
  { key: 'cashOut', bar: 'bg-gold' },
  { key: 'lent', bar: 'bg-debt' },
  { key: 'repaidToMe', bar: 'bg-paid' },
]

const LABEL_KEY = { myShare: 'myShare', cashOut: 'cashOut', lent: 'lent', repaidToMe: 'repaid' } as const

/** สรุปเดือน: what happened to my money in one month. */
export function SummaryScreen({ data, onGoToBill }: { data: AppData; onGoToBill: () => void }) {
  const t = useT()
  // Read once, when the page opens: a month picked later never jumps under the owner.
  const [thisMonth] = useState(() => toLocalDate(new Date()).slice(0, 7))
  const [month, setMonth] = useState(thisMonth)
  const summary = monthSummary(data.entries, data.groups, 'me', month)
  const { totals } = summary
  const empty = isEmptyMonth(summary)
  const groupName = (id: string | null) =>
    id === null ? t.noGroup : data.groups.find((g) => g.id === id)?.name || t.untitledGroup

  // Every bar is measured against the biggest of the four, so they compare.
  const biggest = Math.max(...FIGURES.map(({ key }) => totals[key]))
  const width = (value: number) => (value === 0 || biggest === 0 ? 0 : Math.max(MIN_BAR, (value / biggest) * 100))

  return (
    <div className="mx-auto w-full max-w-xl pb-6">
      <h1 className="pb-2 text-lg font-medium">{t.summary.title}</h1>

      <div className="mb-4 flex items-center gap-2" role="group" aria-label={t.summary.monthPicker}>
        <button
          type="button"
          className="btn btn-quiet min-w-11 px-0"
          aria-label={t.summary.prev}
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft aria-hidden size={22} />
        </button>
        <p className="min-w-0 flex-1 text-center text-lg font-medium" aria-live="polite">
          {formatMonth(month)}
        </p>
        <button
          type="button"
          className="btn btn-quiet min-w-11 px-0 disabled:opacity-30"
          aria-label={t.summary.next}
          disabled={month >= thisMonth}
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight aria-hidden size={22} />
        </button>
      </div>

      {empty ? (
        <div className="space-y-3 py-6 text-center">
          <img src={`${import.meta.env.BASE_URL}icons/mascot.svg`} alt="" width={112} height={112} className="mx-auto" />
          <p>{month === thisMonth ? t.summary.emptyNow : t.summary.emptyPast}</p>
          {month === thisMonth && (
            <button type="button" className="btn" onClick={onGoToBill}>
              {t.goToBill}
            </button>
          )}
        </div>
      ) : (
        <>
          <section className="space-y-4" aria-label={t.summary.title}>
            {FIGURES.map(({ key, bar }, index) => {
              const label = t.summary[LABEL_KEY[key]]
              return (
                <div key={key}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <h2 className={index === 0 ? 'font-medium' : ''}>{label}</h2>
                    <p className={`money ${index === 0 ? 'text-3xl font-medium' : 'text-lg'}`}>
                      {formatBaht(totals[key])}
                    </p>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-edge/20" aria-hidden>
                    <div className={`h-full rounded-full ${bar}`} style={{ width: `${width(totals[key])}%` }} />
                  </div>
                </div>
              )
            })}
          </section>
          <p className="mt-3 text-sm">{t.summary.barsNote}</p>

          <section className="mt-8" aria-labelledby="by-group">
            <h2 id="by-group" className="pb-1 font-medium">
              {t.summary.byGroup}
            </h2>
            <ul>
              {summary.byGroup.map((group) => (
                <li key={group.groupId ?? 'none'} className="border-b border-line py-2">
                  <p className="font-medium wrap-anywhere">{groupName(group.groupId)}</p>
                  <p className="font-money text-sm tabular-nums">
                    {FIGURES.filter(({ key }) => group[key] > 0)
                      .map(({ key }) => `${t.summary.groupParts[LABEL_KEY[key]]} ${formatBaht(group[key])}`)
                      .join(' · ')}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  )
}
