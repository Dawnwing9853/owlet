import { ChevronDown, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { formatBaht } from '../../domain/money'
import type { Bill, Person } from '../../domain/types'
import { ME_ID } from '../../storage/schema'
import { formatDate } from '../../ui/format'
import { focusAfterRender } from '../../ui/focus'
import { changeBetween } from '../../domain/reminder'
import { Receipt } from '../../ui/Receipt'
import { ShareBar } from './ShareBar'
import { billHistory, billTotal, savedReceipt } from './history'
import type { AppData } from '../../storage/parse'
import { useT } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'

export interface HistoryActions {
  /** The saved bill currently open for editing, if any. */
  editing: { id: string; title: string } | null
  /** True if editing this bill would drop unsaved changes to another one. */
  needsDiscard: (billId: string) => boolean
  onEdit: (bill: Bill) => void
  /** Returns false if it couldn't be deleted. */
  onDelete: (bill: Bill) => boolean
  onGoToBill: () => void
}

export function HistoryList({ data, ...actions }: { data: AppData } & HistoryActions) {
  const t = useT()
  const [openId, setOpenId] = useState<string | null>(null)
  const bills = billHistory(data.entries)

  if (bills.length === 0) {
    return (
      <EmptyState
        action={
          <button type="button" className="btn" onClick={actions.onGoToBill}>
            {t.goToBill}
          </button>
        }
      >
        {t.history.empty}
      </EmptyState>
    )
  }

  return (
    <ul>
      {bills.map((bill) => (
        <HistoryRow
          key={bill.id}
          bill={bill}
          people={data.people}
          promptPayId={data.settings.myPromptPayId}
          open={openId === bill.id}
          onToggle={() => setOpenId(openId === bill.id ? null : bill.id)}
          {...actions}
        />
      ))}
    </ul>
  )
}

function HistoryRow({
  bill,
  people,
  promptPayId,
  open,
  onToggle,
  editing,
  needsDiscard,
  onEdit,
  onDelete,
}: Omit<HistoryActions, 'onGoToBill'> & {
  bill: Bill
  people: Person[]
  promptPayId: string | undefined
  open: boolean
  onToggle: () => void
}) {
  const t = useT()
  const nameOf = (bill: Bill) => bill.title || t.untitledBill
  const [asking, setAsking] = useState<'delete' | 'discard' | null>(null)
  const [failed, setFailed] = useState(false)
  const total = billTotal(bill)
  const headCount = Object.keys(bill.owed).length
  const beingEdited = editing?.id === bill.id
  const panelId = `history-${bill.id}-panel`

  return (
    <li className="border-b border-line">
      <button
        type="button"
        className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setAsking(null)
          onToggle()
        }}
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-anywhere">{nameOf(bill)}</span>
          <span className="block text-sm">
            {t.history.meta(formatDate(bill.date), headCount, beingEdited)}
          </span>
        </span>
        <span className="money">{formatBaht(total)}</span>
        <ChevronDown aria-hidden size={18} className={`flex-none ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="pb-3">
          {asking === 'delete' ? (
            <div className="rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
              <p className="wrap-anywhere">
                {t.history.deleteAsk(nameOf(bill))} <span className="money">{formatBaht(total)}</span>?
              </p>
              <p className="text-pretty">
                <span className="whitespace-nowrap">{t.history.balancesChange}</span> {t.history.balancesChangeRest}{' '}
                <span className="whitespace-nowrap">{t.cannotUndo}</span>
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    if (!onDelete(bill)) setFailed(true)
                  }}
                >
                  {t.history.deleteBill}
                </button>
                {/* The safe choice gets focus. */}
                <button
                  type="button"
                  className="btn btn-quiet"
                  autoFocus
                  onClick={() => {
                    setAsking(null)
                    focusAfterRender(`delete-${bill.id}`)
                  }}
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          ) : asking === 'discard' ? (
            <div className="rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
              <p className="wrap-anywhere">{t.history.discardAsk(editing?.title ?? '')}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className="btn" onClick={() => onEdit(bill)}>
                  {t.history.discardAndEdit}
                </button>
                <button
                  type="button"
                  className="btn btn-quiet"
                  autoFocus
                  onClick={() => {
                    setAsking(null)
                    focusAfterRender(`edit-${bill.id}`)
                  }}
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                id={`edit-${bill.id}`}
                type="button"
                className="btn"
                onClick={() => (needsDiscard(bill.id) ? setAsking('discard') : onEdit(bill))}
              >
                <Pencil aria-hidden size={18} />
                {beingEdited ? t.keepEditing : t.edit}
              </button>
              <button
                id={`delete-${bill.id}`}
                type="button"
                className="btn btn-quiet"
                onClick={() => setAsking('delete')}
              >
                <Trash2 aria-hidden size={18} />
                {t.delete}
              </button>
            </div>
          )}
          {failed && (
            <p className="attention mt-2" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>{t.deleteFailed}</span>
            </p>
          )}
        </div>
      )}

      {open && <OpenBill bill={bill} people={people} promptPayId={promptPayId} panelId={panelId} />}
    </li>
  )
}

/** Worked out only while a row is open: a long history stays quick. */
function OpenBill({
  bill,
  people,
  promptPayId,
  panelId,
}: {
  bill: Bill
  people: Person[]
  promptPayId: string | undefined
  panelId: string
}) {
  const { breakdown, summaryOnly } = savedReceipt(bill)
  const listed = people.filter((p) => bill.owed[p.id] !== undefined || bill.payers[p.id] !== undefined || p.id === ME_ID)
  // What each friend owes me for this bill alone, so their QR asks for exactly that.
  const owedToMe: Record<string, number> = {}
  for (const person of listed) {
    const owed = changeBetween(bill, ME_ID, person.id)
    if (owed > 0) owedToMe[person.id] = owed
  }
  const receipt = (qrSize?: number) => (
    <Receipt
      title={bill.title}
      date={bill.date}
      draft={bill}
      breakdown={breakdown}
      people={listed}
      summaryOnly={summaryOnly}
      pay={promptPayId ? { promptPayId, owedToMe } : undefined}
      qrSize={qrSize}
    />
  )
  return (
    <div id={panelId}>
      <div className="pb-3 drop-shadow-sm">{receipt()}</div>
      <ShareBar bill={bill} people={listed} promptPayId={promptPayId} receipt={receipt} />
    </div>
  )
}
