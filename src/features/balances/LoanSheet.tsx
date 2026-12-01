import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { toLocalDate } from '../../domain/date'
import { parseBaht } from '../../domain/money'
import type { Group, Person, PersonId, Satang } from '../../domain/types'
import type { LoanInput } from '../../storage/repository'
import { MoneyInput } from '../../ui/MoneyInput'
import { PersonToggle } from '../../ui/PersonChip'
import { Sheet } from '../../ui/Sheet'
import { closeSheet } from '../../ui/closeSheet'
import { friendsToList } from '../settings/history'
import { useT } from '../../i18n'

type Direction = 'lent' | 'borrowed'

interface Props {
  people: Person[]
  /** Groups that can be picked (not archived). */
  groups: Group[]
  /** Chosen already when opened from a person's page. */
  personId?: PersonId
  onSave: (loan: LoanInput) => boolean
  onGoToBill: () => void
  onClose: () => void
}

export function LoanSheet({ people, groups, personId, onSave, onGoToBill, onClose }: Props) {
  const t = useT()
  const friends = friendsToList(people)
  const [direction, setDirection] = useState<Direction>('lent')
  const [picked, setPicked] = useState<PersonId | null>(personId ?? null)
  const [text, setText] = useState('')
  const [date, setDate] = useState(() => toLocalDate(new Date()))
  const [note, setNote] = useState('')
  const [groupPick, setGroupPick] = useState<string | null>(null)
  const [showError, setShowError] = useState(false)
  const [failed, setFailed] = useState(false)

  if (friends.length === 0) {
    return (
      <Sheet title={t.loan.title} titleId="loan-title" onClose={onClose}>
        <p className="my-3">{t.loan.noFriends}</p>
        <div className="flex gap-2">
          <button type="button" className="btn" onClick={() => (onGoToBill(), onClose())}>
            {t.goToBill}
          </button>
          <button type="button" className="btn btn-quiet" onClick={closeSheet}>
            {t.close}
          </button>
        </div>
      </Sheet>
    )
  }

  // Only groups the picked friend is in; changing the friend drops a group they are not in.
  const groupOptions = picked === null ? [] : groups.filter((g) => g.memberIds.includes(picked))
  const groupId = groupOptions.some((g) => g.id === groupPick) ? groupPick : null

  const amount: Satang | null = parseBaht(text)
  const amountError = text.trim() === '' || amount === null || amount === 0 ? t.numberHint('500') : null
  const dateError = date === '' ? t.loan.pickDate : null

  function save() {
    if (picked === null) return document.getElementById(`loan-person-${friends[0]!.id}`)?.focus()
    if (amountError !== null || dateError !== null || amount === null) {
      setShowError(true)
      document.getElementById(amountError !== null ? 'loan-amount' : 'loan-date')?.focus()
      return
    }
    const [lenderId, borrowerId] = direction === 'lent' ? ['me', picked] : [picked, 'me']
    const ok = onSave({
      date,
      lenderId,
      borrowerId,
      amount,
      ...(groupId === null ? {} : { groupId }),
      ...(note.trim() ? { note: note.trim() } : {}),
    })
    if (ok) document.getElementById('loan-amount')?.closest('dialog')?.close()
    else setFailed(true)
  }

  return (
    <Sheet title={t.loan.title} titleId="loan-title" onClose={onClose}>
      <div className="mt-3 space-y-4">
        <fieldset>
          <legend className="sr-only">{t.loan.direction}</legend>
          <div className="flex gap-2" role="radiogroup" aria-label={t.loan.direction}>
            {(
              [
                ['lent', t.loan.lent],
                ['borrowed', t.loan.borrowed],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={direction === key}
                className={`btn flex-1 ${direction === key ? 'btn-primary' : ''}`}
                onClick={() => setDirection(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <p id="loan-who">{direction === 'lent' ? t.loan.whoBorrows : t.loan.whoLends}</p>
          <div className="mt-2 flex flex-wrap gap-2.5" role="group" aria-labelledby="loan-who">
            {friends.map((person) => (
              <PersonToggle
                key={person.id}
                id={`loan-person-${person.id}`}
                person={person}
                selected={picked === person.id}
                onToggle={() => setPicked(person.id)}
              />
            ))}
          </div>
        </div>

        {groupOptions.length > 0 && (
          <div>
            <p id="loan-group">
              {t.loan.group} <span className="text-sm">{t.optional}</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-labelledby="loan-group">
              {[null, ...groupOptions].map((g) => (
                <button
                  key={g?.id ?? 'none'}
                  type="button"
                  role="radio"
                  aria-checked={(groupId ?? null) === (g?.id ?? null)}
                  className={`btn wrap-anywhere ${(groupId ?? null) === (g?.id ?? null) ? 'btn-primary' : ''}`}
                  onClick={() => setGroupPick(g?.id ?? null)}
                >
                  {g ? g.name || t.untitledGroup : t.noGroup}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <label htmlFor="loan-amount" className="block">
            {t.howMuch}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <MoneyInput
              id="loan-amount"
              className="min-w-0 flex-1"
              value={text}
              onChange={(value) => {
                setText(value)
                setFailed(false)
              }}
              error={amountError}
              showError={showError}
              placeholder="0.00"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label htmlFor="loan-date" className="block">
            {t.date}
          </label>
          <input
            id="loan-date"
            type="date"
            className="field"
            value={date}
            aria-invalid={showError && dateError !== null}
            onChange={(event) => setDate(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="loan-note" className="block">
            {t.note} <span className="text-sm">{t.optional}</span>
          </label>
          <input
            id="loan-note"
            className="field"
            autoComplete="off"
            enterKeyHint="done"
            placeholder={t.loan.notePlaceholder}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>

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
