import { CircleCheck, TriangleAlert, Undo2, X } from 'lucide-react'
import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { formatBaht } from '../../domain/money'
import { useT } from '../../i18n'
import type { Bill, Person, PersonId } from '../../domain/types'
import type { AppData } from '../../storage/parse'
import type { BillInput, SaveFailure, SaveResult } from '../../storage/repository'
import { Tabs } from '../../ui/Tabs'
import { focusAfterRender } from '../../ui/focus'
import { useBarHeight } from '../../ui/useBarHeight'
import { AssignDialog } from './AssignDialog'
import { EditingBanner } from './EditingBanner'
import { GroupPicker } from './GroupPicker'
import { ItemsStep } from './ItemsStep'
import { LiveReceipt } from './LiveReceipt'
import { PeopleSection } from './PeopleSection'
import { ShareStep } from './ShareStep'
import { nameFieldId, priceFieldId, shareRowId } from './fieldIds'
import {
  evaluate,
  firstProblem,
  isBlankRow,
  setSharers,
  toBillInput,
  type BillForm,
  type Problem,
} from './billForm'

type Step = 'items' | 'share'

/** The last deletion or bulk change. Any later change drops it. */
interface Undo {
  before: BillForm
  message: string
  step: Step
  /** What to focus once it is back. */
  restoredId: string
}

const SAVE_FAILURE_KEY: Record<SaveFailure['reason'], 'write-failed' | 'store-unavailable' | 'unknown-person' | 'invalid'> = {
  'write-failed': 'write-failed',
  'store-unavailable': 'store-unavailable',
  'unknown-person': 'unknown-person',
  'invalid-bill': 'invalid',
  'invalid-data': 'invalid',
  // Only the repayment and group changes return these.
  'invalid-repayment': 'invalid',
  'unknown-group': 'invalid',
  'group-not-settled': 'invalid',
}

interface Props {
  data: AppData
  form: BillForm
  onChange: (form: BillForm) => void
  /** Set while a saved bill is being edited. */
  editing: { title: string; changed: boolean; onStop: () => void } | null
  onSaveBill: (input: BillInput) => SaveResult<Bill>
  /** The app swaps in the next form: a fresh one, or the draft set aside. */
  onSaved: (bill: Bill) => void
  onAddPerson: (name: string) => SaveResult<Person>
}

/** "ยังไม่ได้ใส่ราคา 1 รายการ · ยอดยังไม่รวม": a line break never splits the part after the dot. */
function StatusText({ message }: { message: string }) {
  const [what, effect] = message.split(' · ')
  return (
    <span>
      {what}
      {effect && (
        <>
          {' · '}
          <span className="whitespace-nowrap">{effect}</span>
        </>
      )}
    </span>
  )
}

/** Give it a `key` per bill, so steps, ticks and messages don't carry across. */
export function BillScreen({ data, form, onChange, editing, onSaveBill, onSaved, onAddPerson }: Props) {
  const t = useT()
  const steps = [
    ['items', t.bill.stepItems],
    ['share', t.bill.stepShare],
  ] as const
  const [step, setStep] = useState<Step>('items')
  const [selected, setSelected] = useState<string[]>([])
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [assigning, setAssigning] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [saved, setSaved] = useState<Bill | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [undo, setUndo] = useState<Undo | null>(null)
  const [focusTarget, setFocusTarget] = useState<{ id: string } | null>(null)

  const bottomBar = useRef<HTMLDivElement>(null)
  useBarHeight(bottomBar)

  const { draft, breakdown } = evaluate(form)
  const problem = firstProblem(form, breakdown, (id) => data.people.find((p) => p.id === id)?.name)
  // With 30 people the receipt is the slow part, so typing doesn't wait for it.
  const receiptForm = useDeferredValue(form)

  const pickable = data.people.filter((p) => !p.archived || form.peopleIds.includes(p.id))
  const inBill = data.people.filter((p) => form.peopleIds.includes(p.id))
  const ticked = selected.filter((id) => form.items.some((row) => row.id === id && !isBlankRow(row)))

  useEffect(() => {
    if (!focusTarget) return
    const element = document.getElementById(focusTarget.id)
    if (!element) return
    element.focus({ preventScroll: true })
    // An open row with 30 people is taller than the screen: keep its title in view.
    const tall = element.offsetHeight > window.innerHeight / 2
    element.scrollIntoView({ block: tall ? 'start' : 'center' })
  }, [focusTarget])

  const focusLater = (id: string) => setFocusTarget({ id })

  function change(next: BillForm) {
    onChange(next)
    setSaved(null)
    setFailure(null)
    // Undo puts the whole form back, so it must not outlive a newer change.
    setUndo(null)
  }

  function changeWithUndo(next: BillForm, message: string, restoredId: string) {
    change(next)
    setUndo({ before: form, message, step, restoredId })
  }

  function takeBack({ before, step: where, restoredId }: Undo) {
    change(before)
    setStep(where)
    focusLater(restoredId)
  }

  function shareWith(personIds: PersonId[]) {
    changeWithUndo(
      setSharers(form, ticked, personIds),
      t.bill.shareChanged(ticked.length),
      shareRowId(ticked[0]!),
    )
    endSelection()
  }

  function goTo({ step: target, rowId, personId }: Problem) {
    setStep(target)
    if (target === 'share') {
      if (rowId) setOpenRow(rowId)
      focusLater(rowId ? shareRowId(rowId) : personId ? `paid-${personId}` : 'payers')
      return
    }
    if (rowId) {
      const row = form.items.find((r) => r.id === rowId)
      focusLater(row && row.name.trim() === '' && row.priceText.trim() === '' ? nameFieldId(rowId) : priceFieldId(rowId))
    } else if (breakdown.issues.some((i) => i.type === 'no-items')) {
      focusLater(nameFieldId(form.items[0]!.id))
    } else if (breakdown.issues.some((i) => i.type === 'invalid-service-pct')) {
      focusLater('service-pct')
    } else if (breakdown.issues.some((i) => i.type.includes('discount'))) {
      focusLater('discount')
    } else {
      focusLater('bill-date')
    }
  }

  function save() {
    if (problem) {
      setShowErrors(true)
      goTo(problem)
      return
    }
    const result = onSaveBill(toBillInput(form, draft))
    if (!result.ok) {
      setFailure(t.bill.saveFailure[SAVE_FAILURE_KEY[result.reason]])
      return
    }
    setSaved(result.value)
    onSaved(result.value)
    setStep('items')
    setSelected([])
    setOpenRow(null)
    setShowErrors(false)
    setFailure(null)
    setUndo(null)
    window.scrollTo({ top: 0 })
  }

  function addFriend(name: string): { id: PersonId } | { error: string } {
    const result = onAddPerson(name)
    return result.ok ? { id: result.value.id } : { error: t.bill.addFriendFailed }
  }

  function endSelection() {
    if (ticked[0]) focusAfterRender(shareRowId(ticked[0]), { preventScroll: true })
    setSelected([])
  }

  const picking = step === 'share' && ticked.length > 0
  const savedTotal = saved ? Object.values(saved.owed).reduce((a, b) => a + b, 0) : 0

  return (
    <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:content-start lg:items-start lg:gap-x-10">
      <div className="min-w-0">
        <h1 className="sr-only">{editing ? t.bill.headingEdit : t.bill.headingNew}</h1>

        {editing && <EditingBanner {...editing} />}
        <Tabs label={t.bill.stepsLabel} tabs={steps} value={step} panelId="step-panel" onChange={setStep} />

        {saved && (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-paper py-1 pl-3" role="status">
            <CircleCheck aria-hidden size={20} className="flex-none text-primary" />
            <p className="min-w-0 flex-1 wrap-anywhere">
              {t.bill.saved(saved.title || t.billWord)} <span className="money">{formatBaht(savedTotal)}</span>
            </p>
            <button
              type="button"
              className="btn btn-quiet btn-icon"
              aria-label={t.close}
              onClick={() => {
                setSaved(null)
                focusAfterRender(`tab-${step}`)
              }}
            >
              <X aria-hidden size={18} />
            </button>
          </div>
        )}

        <div id="step-panel" role="tabpanel" aria-labelledby={`tab-${step}`} className="pb-6">
          {step === 'items' ? (
            <ItemsStep
              form={form}
              onChange={change}
              onUndoableChange={changeWithUndo}
              onFocusLater={focusLater}
              showErrors={showErrors}
              people={
                <>
                  <GroupPicker form={form} groups={data.groups.filter((g) => !g.archived)} onChange={change} />
                  <PeopleSection form={form} people={pickable} onChange={change} onAddFriend={addFriend} />
                </>
              }
            />
          ) : (
            <ShareStep
              form={form}
              breakdown={breakdown}
              people={inBill}
              onChange={change}
              selected={ticked}
              onSelect={setSelected}
              openRow={openRow}
              onOpenRow={setOpenRow}
              showErrors={showErrors}
              onGoToItems={() => setStep('items')}
            />
          )}
        </div>
      </div>

      {/* One receipt: below step 2 on a phone, always beside the form when wide. */}
      <aside
        className={`pb-6 drop-shadow-sm lg:sticky lg:top-4 lg:block lg:max-h-[calc(100dvh-14rem)] lg:overflow-y-auto ${
          step === 'share' ? '' : 'hidden'
        }`}
      >
        <LiveReceipt form={receiptForm} people={data.people} />
      </aside>

      <div
        ref={bottomBar}
        className="above-nav sticky z-10 -mx-4 mt-auto border-t-2 border-line bg-bg px-4 py-2 lg:col-span-2"
      >
        {/* Always here, so screen readers hear what appears inside it. */}
        <div role="status">
          {undo && !picking && (
            <div className="mb-2 flex items-center gap-2 border-b border-line pb-2">
              <p className="min-w-0 flex-1 text-balance wrap-anywhere">{undo.message}</p>
              <button type="button" className="btn" onClick={() => takeBack(undo)}>
                <Undo2 aria-hidden size={18} />
                {t.undo}
              </button>
              <button
                type="button"
                className="btn btn-quiet btn-icon -mr-2"
                aria-label={t.bill.closeUndo}
                onClick={() => {
                  setUndo(null)
                  focusAfterRender(`tab-${step}`)
                }}
              >
                <X aria-hidden size={18} />
              </button>
            </div>
          )}
        </div>

        {picking && (
          <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-line pb-2">
            <button
              type="button"
              className="btn btn-quiet btn-icon -ml-2"
              aria-label={t.bill.cancelSelection}
              onClick={endSelection}
            >
              <X aria-hidden size={18} />
            </button>
            <span className="mr-auto whitespace-nowrap">{t.bill.selected(ticked.length)}</span>
            <button
              type="button"
              className="btn"
              onClick={() => shareWith(form.peopleIds)}
            >
              {t.everyone}
            </button>
            <button type="button" className="btn" onClick={() => setAssigning(true)}>
              {t.bill.pickPeople}
            </button>
          </div>
        )}

        {/* The same shape in every state, so the total never moves while it is
            being checked against the receipt. Only a huge amount wraps. */}
        <div className="flex flex-wrap items-center gap-x-3">
          {/* No min-w-0: the amount keeps its width, so the button moves down
              instead of covering it. */}
          <p className="flex-auto">
            <span className="block text-sm leading-5">{t.bill.netTotal}</span>
            {/* Coin gold under the number (P6): gold stays a shape, never text colour. */}
            <span className="money block text-[1.75rem] leading-9 font-semibold" data-testid="grand-total">
              <span className="underline decoration-gold decoration-2 underline-offset-[6px]">
                {formatBaht(breakdown.totals.total)}
              </span>
            </span>
          </p>
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-13 flex-none px-4 text-lg"
            // Not aria-disabled: while blocked it still works, by going to the problem.
            data-blocked={problem !== null}
            aria-describedby="save-status"
            onClick={save}
          >
            {editing ? t.bill.saveEdit : t.save}
          </button>
        </div>
        <div id="save-status" className="min-h-6 leading-6" aria-live="polite">
          {failure ? (
            <p className="attention" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>{failure}</span>
            </p>
          ) : problem ? (
            <p className="attention">
              <TriangleAlert aria-hidden size={16} />
              <StatusText message={problem.message} />
            </p>
          ) : (
            <p className="flex items-center gap-1.5">
              <CircleCheck aria-hidden size={16} />
              {t.bill.ready}
            </p>
          )}
        </div>
      </div>

      {assigning && (
        <AssignDialog
          count={ticked.length}
          people={inBill}
          onClose={() => setAssigning(false)}
          onApply={(personIds) => {
            shareWith(personIds)
            setAssigning(false)
          }}
        />
      )}
    </div>
  )
}
