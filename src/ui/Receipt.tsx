// The bill as a thermal receipt. Black and white on purpose: no person colours.
import { ChevronDown } from 'lucide-react'
import { formatBaht } from '../domain/money'
import { personName, useT } from '../i18n'
import type { BillBreakdown, BillDraft } from '../domain/split'
import type { Person, PersonId, Satang } from '../domain/types'
import { PromptPayQr } from './PromptPayQr'
import { formatDate } from './format'

interface Props {
  title: string
  date: string
  draft: BillDraft
  breakdown: BillBreakdown
  /** In the order they should be listed. */
  people: Person[]
  /** Show only saved totals and amounts, with no worked-out details. */
  summaryOnly?: boolean
  /** My PromptPay, and what each person owes me for this bill: they get a QR for that. */
  pay?: { promptPayId: string; owedToMe: Record<PersonId, Satang> }
  /** Side of each friend's QR, in px. */
  qrSize?: number
}

function Line({ label, amount, strong }: { label: string; amount: Satang; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${strong ? 'text-lg font-medium' : ''}`}>
      <span className="min-w-0 wrap-anywhere">{label}</span>
      <span className="money">{formatBaht(amount)}</span>
    </div>
  )
}

export function Receipt({ title, date, draft, breakdown, people, summaryOnly, pay, qrSize = 88 }: Props) {
  const t = useT()
  const nameOf = (id: PersonId) => {
    const person = people.find((p) => p.id === id)
    return person ? personName(person) : t.unknownName
  }
  const { totals, unassigned } = breakdown
  const priced = draft.items.filter((item) => Number.isFinite(item.price))
  const sharers = people.filter((p) => breakdown.people[p.id])
  const payers = Object.entries(draft.payers).filter(([, paid]) => Number.isFinite(paid) && paid > 0)
  const itemName = (id: string) => {
    const index = draft.items.findIndex((item) => item.id === id)
    return draft.items[index]?.name || t.itemN(index + 1)
  }

  return (
    <article className="receipt" aria-label={t.receipt.label}>
      <header className="pb-2 text-center">
        <h2 className="text-lg font-medium wrap-anywhere">{title.trim() || t.untitledBill}</h2>
        <p className="text-sm">{formatDate(date)}</p>
      </header>

      {priced.length === 0 ? (
        <p className="receipt-rule py-3 text-center text-sm">{t.receipt.empty}</p>
      ) : (
        <>
          <ul className="receipt-rule space-y-3 py-3">
            {priced.map((item) => (
              <li key={item.id}>
                <Line label={itemName(item.id)} amount={item.price} />
                {/* 16px: it holds names. Indented, so it reads as part of its item. */}
                <p className="pl-3 leading-6">
                  {item.sharedBy.length === 0
                    ? t.receipt.nobodyShares
                    : item.sharedBy.length > 4
                      ? t.receipt.sharedByCount(item.sharedBy.length)
                      : t.receipt.sharedBy(item.sharedBy.map(nameOf).join(', '))}
                </p>
              </li>
            ))}
          </ul>

          <div className="receipt-rule space-y-1 py-3">
            {!summaryOnly && <Line label={t.receipt.subtotal} amount={totals.subtotal} />}
            {totals.discount > 0 && <Line label={t.receipt.discount} amount={-totals.discount} />}
            {totals.service > 0 && <Line label={t.receipt.servicePct(draft.servicePct)} amount={totals.service} />}
            {totals.vat > 0 && <Line label={t.receipt.vat7} amount={totals.vat} />}
            <Line label={t.receipt.total} amount={totals.total} strong />
          </div>
        </>
      )}

      {(sharers.length > 0 || (unassigned > 0 && priced.length > 0)) && (
        <section className="receipt-rule py-3">
          <h3 className="pb-1 font-medium">{t.receipt.perPerson}</h3>
          {summaryOnly && <p className="pb-1 text-sm">{t.receipt.asSaved}</p>}
          <ul>
            {sharers.map((person) => {
              const share = breakdown.people[person.id]!
              const owedToMe = pay?.owedToMe[person.id] ?? 0
              // Saved bills only: the friend scans this to pay me their part of it.
              const qr = pay && owedToMe > 0 && (
                <div className="flex items-center justify-between gap-3 pb-2 pl-6">
                  <p className="text-sm">
                    {t.receipt.scanToPay(personName(person), formatBaht(owedToMe))}
                  </p>
                  <PromptPayQr promptPayId={pay.promptPayId} amount={owedToMe} size={qrSize} />
                </div>
              )
              if (summaryOnly) {
                return (
                  <li key={person.id}>
                    <Line label={personName(person)} amount={share.owed} />
                    {qr}
                  </li>
                )
              }
              return (
                <li key={person.id}>
                  <details className="group">
                    <summary className="flex min-h-11 items-center gap-2">
                      <ChevronDown aria-hidden size={16} className="flex-none group-open:rotate-180" />
                      <span className="min-w-0 flex-1 wrap-anywhere">{personName(person)}</span>
                      <span className="money">{formatBaht(share.owed)}</span>
                    </summary>
                    <div className="space-y-0.5 pb-2 pl-6 text-sm">
                      {breakdown.items
                        .filter((item) => item.shares[person.id] !== undefined)
                        .map((item) => (
                          <Line key={item.itemId} label={itemName(item.itemId)} amount={item.shares[person.id]!} />
                        ))}
                      {share.discount > 0 && <Line label={t.receipt.discount} amount={-share.discount} />}
                      {share.service > 0 && <Line label={t.receipt.service} amount={share.service} />}
                      {share.vat > 0 && <Line label={t.receipt.vat} amount={share.vat} />}
                    </div>
                  </details>
                  {qr}
                </li>
              )
            })}
          </ul>
          {unassigned > 0 && <Line label={t.receipt.nobodyShares} amount={unassigned} />}
        </section>
      )}

      {payers.length > 0 && totals.total > 0 && (
        <section className="receipt-rule space-y-1 pt-3">
          <h3 className="font-medium">{t.receipt.whoPaid}</h3>
          {payers.map(([id, paid]) => (
            <Line key={id} label={nameOf(id)} amount={paid} />
          ))}
        </section>
      )}
    </article>
  )
}
