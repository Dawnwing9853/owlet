import type { Group } from '../../domain/types'
import { setGroup, type BillForm } from './billForm'
import { useT } from '../../i18n'

interface Props {
  form: BillForm
  /** Groups that can be picked. Archived ones are left out by the caller. */
  groups: Group[]
  onChange: (form: BillForm) => void
}

/** Optional. Choosing a group brings its members into the bill. */
export function GroupPicker({ form, groups, onChange }: Props) {
  const t = useT()
  const chosen = form.groupId
  // A saved bill can point at a group that is archived or gone: keep showing it.
  const known = groups.find((g) => g.id === chosen)
  if (groups.length === 0 && chosen === undefined) return null

  const options: [string | null, string][] = [
    [null, t.noGroup],
    ...groups.map((g): [string, string] => [g.id, g.name || t.untitledGroup]),
    ...(chosen !== undefined && !known ? ([[chosen, t.groupPicker.earlier]] as [string, string][]) : []),
  ]

  return (
    <section className="section space-y-2" aria-labelledby="group-heading">
      <h2 id="group-heading" className="text-lg font-medium">
        {t.groupPicker.label} <span className="text-sm font-normal">{t.optional}</span>
      </h2>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="group-heading">
        {options.map(([id, label]) => {
          const selected = (chosen ?? null) === id
          return (
            <button
              key={id ?? 'none'}
              id={`bill-group-${id ?? 'none'}`}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`btn wrap-anywhere ${selected ? 'btn-primary' : ''}`}
              onClick={() => onChange(setGroup(form, id, id === null ? [] : (groups.find((g) => g.id === id)?.memberIds ?? [])))}
            >
              {label}
            </button>
          )
        })}
      </div>
    </section>
  )
}
