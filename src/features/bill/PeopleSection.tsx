import { TriangleAlert, UserPlus, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Person, PersonId } from '../../domain/types'
import { PersonToggle } from '../../ui/PersonChip'
import { focusAfterRender } from '../../ui/focus'
import { personUsage, removePerson, addPerson, selectEveryone, type BillForm } from './billForm'
import { personName, useT } from '../../i18n'

interface Props {
  form: BillForm
  /** Everyone who can be picked, in a fixed order so nothing jumps around. */
  people: Person[]
  onChange: (form: BillForm) => void
  /** Saves a new friend. Returns their id, or a message saying why not. */
  onAddFriend: (name: string) => { id: PersonId } | { error: string }
}

export function PeopleSection({ form, people, onChange, onAddFriend }: Props) {
  const t = useT()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [leaving, setLeaving] = useState<Person | null>(null)

  function toggle(person: Person) {
    if (!form.peopleIds.includes(person.id)) return onChange(addPerson(form, person.id))
    const usage = personUsage(form, person.id)
    if (usage.items > 0 || usage.paid) return setLeaving(person)
    onChange(removePerson(form, person.id))
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim() === '') return setError(t.enterNameFirst)
    const result = onAddFriend(name)
    if ('error' in result) return setError(result.error)
    onChange(addPerson(form, result.id))
    setName('')
    setError(null)
  }

  const leavingUsage = leaving ? personUsage(form, leaving.id) : null
  const allIn = people.every((person) => form.peopleIds.includes(person.id))

  return (
    <section className="section space-y-3" aria-labelledby="people-heading">
      <h2 id="people-heading" className="flex items-baseline justify-between gap-3 text-lg font-medium">
        {t.people.who}
        <span className="text-base font-normal">{t.headCount(form.peopleIds.length)}</span>
      </h2>

      <div className="flex flex-wrap gap-2.5">
        {people.map((person) => (
          <PersonToggle
            key={person.id}
            id={`bill-person-${person.id}`}
            person={person}
            selected={form.peopleIds.includes(person.id)}
            onToggle={() => toggle(person)}
          />
        ))}
      </div>

      {/* With one friend, their chip is already one tap. It stays put once used,
          so nothing jumps and focus has somewhere to be. */}
      {people.length > 2 && (
        <button
          type="button"
          className="btn"
          aria-disabled={allIn}
          onClick={() => {
            if (allIn) return
            setLeaving(null)
            onChange(
              selectEveryone(
                form,
                people.map((person) => person.id),
              ),
            )
          }}
        >
          <Users aria-hidden size={18} />
          {allIn ? t.people.allIn : t.assign.selectAll}
        </button>
      )}

      {leaving && leavingUsage && (
        <div className="rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
          <p className="wrap-anywhere">
            {t.people.removeAsk(personName(leaving))}
            {t.people.removeDetail(leavingUsage.items, leavingUsage.paid)}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                onChange(removePerson(form, leaving.id))
                setLeaving(null)
                focusAfterRender(`bill-person-${leaving.id}`)
              }}
            >
              {t.people.remove}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setLeaving(null)
                focusAfterRender(`bill-person-${leaving.id}`)
              }}
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      <form className="flex flex-wrap items-start gap-2" onSubmit={submit}>
        <label htmlFor="new-friend" className="sr-only">
          {t.newFriendName}
        </label>
        <input
          id="new-friend"
          className="field flex-1 basis-40"
          placeholder={t.newFriendName}
          autoComplete="off"
          enterKeyHint="done"
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setError(null)
          }}
        />
        <button type="submit" className="btn">
          <UserPlus aria-hidden size={18} />
          {t.add}
        </button>
        {error && (
          <p className="attention basis-full text-sm" role="alert">
            <TriangleAlert aria-hidden size={16} />
            <span>{error}</span>
          </p>
        )}
      </form>
    </section>
  )
}
