import { ChevronDown, Plus, Split, Trash2, TriangleAlert } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { newId } from '../../storage/ids'
import { MoneyInput } from '../../ui/MoneyInput'
import { focusAfterRender } from '../../ui/focus'
import {
  addRow,
  amountError,
  isBlankRow,
  parseServicePct,
  priceError,
  removeRow,
  splitWholeBill,
  updateRow,
  type BillForm,
} from './billForm'
import { nameFieldId, priceFieldId } from './fieldIds'
import { useT } from '../../i18n'

interface Props {
  form: BillForm
  onChange: (form: BillForm) => void
  /** A change the owner may want back, with how to name it and where it was. */
  onUndoableChange: (form: BillForm, message: string, restoredId: string) => void
  /** Moves focus once the new field exists. */
  onFocusLater: (elementId: string) => void
  showErrors: boolean
  /** The people section sits between the date and the items. */
  people: ReactNode
}

export function ItemsStep({ form, onChange, onUndoableChange, onFocusLater, showErrors, people }: Props) {
  const t = useT()
  const [extrasOpen, setExtrasOpen] = useState(false)

  function goToNext(rowId: string) {
    const next = form.items[form.items.findIndex((row) => row.id === rowId) + 1]
    if (next) return onFocusLater(nameFieldId(next.id))
    const id = newId('i')
    onChange(addRow(form, id))
    onFocusLater(nameFieldId(id))
  }

  const onEnter = (action: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
    // While a Thai or other keyboard is still composing, Enter belongs to it.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    action()
  }

  const serviceError = form.serviceOn && Number.isNaN(parseServicePct(form.servicePctText))
  // A mistake inside the folded part must never stay hidden.
  const showExtras = extrasOpen || serviceError || (showErrors && amountError(form.discountText) !== null)
  const extrasSummary = [
    form.serviceOn && !serviceError && t.items.serviceSummary(form.servicePctText.trim()),
    form.vat && 'VAT 7%',
    form.discountText.trim() !== '' && t.items.discountShort,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div>
          <label htmlFor="bill-title" className="block">
            {t.items.billName}
          </label>
          <input
            id="bill-title"
            className="field"
            placeholder={t.items.billNamePlaceholder}
            autoComplete="off"
            value={form.title}
            onChange={(event) => onChange({ ...form, title: event.target.value })}
          />
        </div>
        <div>
          <label htmlFor="bill-date" className="block">
            {t.date}
          </label>
          <input
            id="bill-date"
            className="field max-w-52"
            type="date"
            value={form.date}
            onChange={(event) => onChange({ ...form, date: event.target.value })}
          />
        </div>
      </div>

      {people}

      <section className="section space-y-3" aria-labelledby="items-heading">
        <h2 id="items-heading" className="text-lg font-medium">
          {t.items.heading}
        </h2>

        <ol className="space-y-2">
          {form.items.map((row, index) => (
            <li key={row.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <input
                id={nameFieldId(row.id)}
                className="field flex-1 basis-0"
                placeholder={t.itemN(index + 1)}
                aria-label={t.items.nameAria(index + 1)}
                autoComplete="off"
                enterKeyHint="next"
                value={row.name}
                onChange={(event) => onChange(updateRow(form, row.id, { name: event.target.value }))}
                onKeyDown={onEnter(() => onFocusLater(priceFieldId(row.id)))}
              />
              {/* contents: the input and its error join this row's layout. The
                  error goes last, so the delete button never moves. */}
              <div className="contents [&>input]:w-28 [&>p]:order-last">
                <MoneyInput
                  id={priceFieldId(row.id)}
                  aria-label={t.items.priceAria(index + 1)}
                  placeholder={t.items.price}
                  enterKeyHint="next"
                  value={row.priceText}
                  error={priceError(row)}
                  showError={showErrors}
                    onChange={(priceText) => onChange(updateRow(form, row.id, { priceText }))}
                  onKeyDown={onEnter(() => goToNext(row.id))}
                />
              </div>
              <button
                type="button"
                className="btn btn-quiet btn-icon"
                aria-label={t.items.removeAria(index + 1, row.name)}
                id={`remove-${row.id}`}
                onClick={() => {
                  const next = removeRow(form, row.id, newId('i'))
                  // An empty row holds nothing worth offering back.
                  if (isBlankRow(row)) onChange(next)
                  else onUndoableChange(next, t.items.removed(row.name.trim() || t.itemN(index + 1)), `remove-${row.id}`)
                  // The same button on the row that moved up: no keyboard pops open.
                  focusAfterRender(`remove-${next.items[Math.min(index, next.items.length - 1)]!.id}`)
                }}
              >
                <Trash2 aria-hidden size={18} />
              </button>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className="btn btn-action"
            onClick={() => {
              const id = newId('i')
              onChange(addRow(form, id))
              onFocusLater(nameFieldId(id))
            }}
          >
            <Plus aria-hidden size={18} />
            {t.items.addItem}
          </button>
          <button
            type="button"
            className="btn btn-action"
            onClick={() => {
              const id = newId('i')
              onChange(splitWholeBill(form, id))
              onFocusLater(priceFieldId(id))
            }}
          >
            <Split aria-hidden size={18} />
            {t.items.splitWhole}
          </button>
        </div>
      </section>

      <section className="section space-y-2">
        <button
          type="button"
          className="btn btn-action w-full justify-between"
          aria-expanded={showExtras}
          aria-controls="extras-panel"
          onClick={() => setExtrasOpen(!extrasOpen)}
        >
          <span className="wrap-anywhere text-left">
            {t.items.extras}
            {extrasSummary && <span className="font-normal"> · {extrasSummary}</span>}
          </span>
          <ChevronDown aria-hidden size={18} className={showExtras ? 'rotate-180' : ''} />
        </button>

        <div id="extras-panel" hidden={!showExtras} className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              className="size-5"
              checked={form.serviceOn}
              onChange={(event) => onChange({ ...form, serviceOn: event.target.checked })}
            />
            {t.items.serviceCharge}
          </label>
          <div className="flex items-center gap-2">
            <input
              id="service-pct"
              className="field money w-24 text-right disabled:opacity-60"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              aria-label={t.items.servicePctAria}
              aria-invalid={serviceError}
              aria-describedby={serviceError ? 'service-error' : undefined}
              disabled={!form.serviceOn}
              value={form.servicePctText}
              onChange={(event) => onChange({ ...form, servicePctText: event.target.value })}
            />
            <span aria-hidden>%</span>
          </div>
          {serviceError && (
            <p id="service-error" className="attention basis-full justify-end text-sm">
              <TriangleAlert aria-hidden size={16} />
              <span>{t.items.range}</span>
            </p>
          )}
        </div>

        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={form.vat}
            onChange={(event) => onChange({ ...form, vat: event.target.checked })}
          />
          {t.items.vat}
        </label>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <label htmlFor="discount" className="flex min-h-11 items-center">
            {t.items.discountBaht}
          </label>
          <div className="contents [&>input]:w-32">
            <MoneyInput
              id="discount"
              placeholder={t.items.none}
              value={form.discountText}
              error={amountError(form.discountText)}
              showError={showErrors}
              onChange={(discountText) => onChange({ ...form, discountText })}
            />
          </div>
        </div>
        </div>
      </section>
    </div>
  )
}
