import { TriangleAlert, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Group, Person, PersonId } from '../../domain/types'
import type { GroupInput } from '../../storage/repository'
import { PersonToggle } from '../../ui/PersonChip'
import { Sheet } from '../../ui/Sheet'
import { closeSheet } from '../../ui/closeSheet'

interface Props {
  /** Set when editing. */
  group?: Group
  /** Friends who can be picked. */
  people: Person[]
  /** Members with entries in the group: they stay in it. */
  lockedIds: ReadonlySet<PersonId>
  /** Saves a new friend. Returns their id, or a message saying why not. */
  onAddFriend: (name: string) => { id: PersonId } | { error: string }
  /** Returns false when it could not be saved. */
  onSave: (input: GroupInput) => boolean
  onClose: () => void
}

export function GroupSheet({ group, people, lockedIds, onAddFriend, onSave, onClose }: Props) {
  const [name, setName] = useState(group?.name ?? '')
  const [picked, setPicked] = useState<PersonId[]>(() => group?.memberIds.filter((id) => id !== 'me') ?? [])
  const [newName, setNewName] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [showError, setShowError] = useState(false)
  const [failed, setFailed] = useState(false)

  const nameError = name.trim() === '' ? 'ใส่ชื่อกลุ่มก่อน' : null
  const membersError = picked.length === 0 ? 'เลือกเพื่อนอย่างน้อยหนึ่งคน' : null
  const title = group ? 'แก้กลุ่ม' : 'สร้างกลุ่ม'

  function toggle(id: PersonId) {
    if (lockedIds.has(id)) return
    setPicked((list) => (list.includes(id) ? list.filter((p) => p !== id) : [...list, id]))
  }

  function addFriend(event: FormEvent) {
    event.preventDefault()
    if (newName.trim() === '') return setAddError('ใส่ชื่อก่อน')
    const result = onAddFriend(newName)
    if ('error' in result) return setAddError(result.error)
    setPicked((list) => [...list, result.id])
    setNewName('')
    setAddError(null)
  }

  function save() {
    if (nameError !== null || membersError !== null) {
      setShowError(true)
      if (nameError !== null) document.getElementById('group-name')?.focus()
      return
    }
    if (onSave({ name, memberIds: picked })) document.getElementById('group-name')?.closest('dialog')?.close()
    else setFailed(true)
  }

  return (
    <Sheet title={title} titleId="group-sheet-title" onClose={onClose}>
      <div className="mt-3 space-y-4">
        <div className="space-y-2">
          <label htmlFor="group-name" className="block">
            ชื่อกลุ่ม
          </label>
          <input
            id="group-name"
            className="field"
            autoComplete="off"
            enterKeyHint="done"
            placeholder="เช่น ทริปเขาใหญ่"
            value={name}
            aria-invalid={showError && nameError !== null}
            aria-describedby={showError && nameError !== null ? 'group-name-error' : undefined}
            onChange={(event) => setName(event.target.value)}
          />
          {showError && nameError !== null && (
            <p id="group-name-error" className="attention text-sm" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>{nameError}</span>
            </p>
          )}
        </div>

        <div>
          <p id="group-members">ใครอยู่ในกลุ่ม</p>
          <p className="text-sm">เราอยู่ในทุกกลุ่มอยู่แล้ว</p>
          <div className="mt-2 flex flex-wrap gap-2.5" role="group" aria-labelledby="group-members">
            {people.map((person) => (
              <PersonToggle
                key={person.id}
                id={`group-person-${person.id}`}
                person={person}
                selected={picked.includes(person.id)}
                onToggle={() => toggle(person.id)}
              />
            ))}
          </div>
          {people.some((p) => lockedIds.has(p.id)) && (
            <p className="mt-2 text-sm">คนที่มีรายการในกลุ่มแล้วเอาออกไม่ได้</p>
          )}
          {showError && membersError !== null && (
            <p className="attention mt-2 text-sm" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>{membersError}</span>
            </p>
          )}
          <form className="mt-3 flex flex-wrap items-start gap-2" onSubmit={addFriend}>
            <label htmlFor="group-new-friend" className="sr-only">
              ชื่อเพื่อนใหม่
            </label>
            <input
              id="group-new-friend"
              className="field flex-1 basis-40"
              placeholder="ชื่อเพื่อนใหม่"
              autoComplete="off"
              enterKeyHint="done"
              value={newName}
              onChange={(event) => {
                setNewName(event.target.value)
                setAddError(null)
              }}
            />
            <button type="submit" className="btn">
              <UserPlus aria-hidden size={18} />
              เพิ่ม
            </button>
            {addError && (
              <p className="attention basis-full text-sm" role="alert">
                <TriangleAlert aria-hidden size={16} />
                <span>{addError}</span>
              </p>
            )}
          </form>
        </div>

        {failed && (
          <p className="attention text-sm" role="alert">
            <TriangleAlert aria-hidden size={16} />
            <span>บันทึกไม่ได้ พื้นที่ในเครื่องอาจเต็ม ลองใหม่อีกที</span>
          </p>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <button type="button" className="btn btn-primary flex-1" onClick={save}>
          บันทึก
        </button>
        <button type="button" className="btn btn-quiet" onClick={closeSheet}>
          ยกเลิก
        </button>
      </div>
    </Sheet>
  )
}
