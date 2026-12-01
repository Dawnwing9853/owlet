import type { Group } from '../../domain/types'
import { setGroup, type BillForm } from './billForm'

interface Props {
  form: BillForm
  /** Groups that can be picked. Archived ones are left out by the caller. */
  groups: Group[]
  onChange: (form: BillForm) => void
}

/** Optional. Choosing a group brings its members into the bill. */
export function GroupPicker({ form, groups, onChange }: Props) {
  const chosen = form.groupId
  // A saved bill can point at a group that is archived or gone: keep showing it.
  const known = groups.find((g) => g.id === chosen)
  if (groups.length === 0 && chosen === undefined) return null

  const options: [string | null, string][] = [
    [null, 'ไม่มีกลุ่ม'],
    ...groups.map((g): [string, string] => [g.id, g.name || 'กลุ่มไม่มีชื่อ']),
    ...(chosen !== undefined && !known ? ([[chosen, 'กลุ่มเดิม']] as [string, string][]) : []),
  ]

  return (
    <section className="section space-y-2" aria-labelledby="group-heading">
      <h2 id="group-heading" className="text-lg font-medium">
        กลุ่ม <span className="text-sm font-normal">(ไม่ใส่ก็ได้)</span>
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
