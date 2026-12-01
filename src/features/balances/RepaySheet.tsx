import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { formatBaht, parseBaht } from '../../domain/money'
import type { Person, Satang } from '../../domain/types'
import { MoneyInput } from '../../ui/MoneyInput'
import { Sheet } from '../../ui/Sheet'
import { closeSheet } from '../../ui/closeSheet'
import { personName, useT } from '../../i18n'

interface Props {
  person: Person
  /** Positive: they owe me. Negative: I owe them. */
  net: Satang
  /** Saves it. Returns false when it could not be saved. */
  onRecord: (amount: Satang) => boolean
  onClose: () => void
}

/** บันทึกคืนเงิน: partly or in full, or more than is owed. */
export function RepaySheet({ person, net, onRecord, onClose }: Props) {
  const t = useT()
  const [text, setText] = useState('')
  const [showError, setShowError] = useState(false)
  const [failed, setFailed] = useState(false)
  const owed = Math.abs(net)
  const theyPay = net > 0
  const amount = parseBaht(text)
  const invalid = text.trim() === '' || amount === null || amount === 0
  const extra = amount !== null && amount > owed ? amount - owed : 0

  function save() {
    if (invalid) {
      setShowError(true)
      document.getElementById('repay-amount')?.focus()
      return
    }
    if (onRecord(amount)) document.getElementById('repay-amount')?.closest('dialog')?.close()
    else setFailed(true)
  }

  return (
    <Sheet
      title={theyPay ? t.repay.titleThey(personName(person)) : t.repay.titleMine(personName(person))}
      titleId="repay-title"
      onClose={onClose}
    >
      <p className="mt-1">
        {theyPay ? t.owesMe : t.iOwe} <span className="money">{formatBaht(owed)}</span>
      </p>

      <div className="mt-3 space-y-2">
        <label htmlFor="repay-amount" className="block">
          {t.repay.howMuch}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <MoneyInput
            id="repay-amount"
            className="min-w-0 flex-1"
            value={text}
            onChange={(value) => {
              setText(value)
              setFailed(false)
            }}
            error={invalid ? t.numberHint('500') : null}
            showError={showError}
            placeholder="0.00"
            autoFocus
            enterKeyHint="done"
          />
          <button type="button" className="btn btn-suggestion" onClick={() => setText((owed / 100).toFixed(2))}>
            {t.repay.full}
          </button>
        </div>
        {extra > 0 && (
          <p className="attention text-sm" role="status">
            <TriangleAlert aria-hidden size={16} />
            <span>
              {t.repay.over} <span className="money">{formatBaht(extra)}</span>{' '}
              {theyPay ? t.repay.becomesIOwe(personName(person)) : t.repay.becomesOwesMe(personName(person))}{' '}
              <span className="money">{formatBaht(extra)}</span>
            </span>
          </p>
        )}
        {failed && (
          <p className="attention text-sm" role="alert">
            <TriangleAlert aria-hidden size={16} />
            <span>{t.saveFailed}</span>
          </p>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <button type="button" className="btn btn-primary flex-1" onClick={save}>
          {t.save}
        </button>
        <button type="button" className="btn btn-quiet" onClick={closeSheet}>
          {t.cancel}
        </button>
      </div>
    </Sheet>
  )
}
