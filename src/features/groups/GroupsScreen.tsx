import { Check, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { formatBaht } from '../../domain/money'
import type { Group, Person, PersonId } from '../../domain/types'
import { entryPersonIds } from '../../domain/ledger'
import type { AppData } from '../../storage/parse'
import type { GroupInput, SaveResult } from '../../storage/repository'
import { Tabs } from '../../ui/Tabs'
import { PersonChip } from '../../ui/PersonChip'
import { focusAfterRender } from '../../ui/focus'
import { friendsToList } from '../settings/history'
import { FriendsList } from './FriendsList'
import { GroupDetail } from './GroupDetail'
import { GroupSheet } from './GroupSheet'
import { groupEntries, groupRows, type GroupRow } from './groups'
import { useT } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'

export interface GroupsActions {
  onCreate: (input: GroupInput) => SaveResult<Group>
  onUpdate: (id: string, input: GroupInput) => SaveResult<Group>
  onSimplify: (id: string, simplify: boolean) => SaveResult<Group>
  onArchive: (id: string, archived: boolean) => SaveResult<Group>
  onAddPerson: (name: string) => SaveResult<Person>
  onRename: (id: PersonId, name: string) => SaveResult<Person>
  onDelete: (id: string) => SaveResult<null>
  onGoToBill: () => void
}

type Tab = 'groups' | 'names'

type Sheet = { kind: 'create' } | { kind: 'edit'; id: string } | null

export function GroupsScreen({ data, active, ...actions }: { data: AppData; active: boolean } & GroupsActions) {
  const t = useT()
  const [groupId, setGroupId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [tab, setTab] = useState<Tab>('groups')
  const tabs = [
    ['groups', t.groups.tabGroups],
    ['names', t.groups.tabNames],
  ] as const

  const rows = groupRows(data.entries, data.groups, data.people, 'me')
  const current = groupId === null ? null : data.groups.find((g) => g.id === groupId)

  // The system back button closes a group's page instead of leaving the app.
  useEffect(() => {
    const onPop = () => setGroupId(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const [wasActive, setWasActive] = useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (!active) {
      setSheet(null)
      setGroupId(null)
    }
  }
  useEffect(() => {
    if (!active && history.state?.owletGroup) history.back()
  }, [active])

  function openGroup(id: string) {
    history.pushState({ owletGroup: id }, '')
    setGroupId(id)
    window.scrollTo({ top: 0 })
  }

  function closeGroup() {
    const id = groupId
    if (history.state?.owletGroup) history.back()
    setGroupId(null)
    if (id !== null) focusAfterRender(`group-${id}`)
  }

  const editing = sheet?.kind === 'edit' ? data.groups.find((g) => g.id === sheet.id) : undefined
  // Friends to pick from, plus members who were archived since.
  const pickable = [
    ...friendsToList(data.people),
    ...data.people.filter((p) => p.archived && editing?.memberIds.includes(p.id)),
  ]
  const locked = new Set<PersonId>(editing ? groupEntries(data.entries, editing.id).flatMap(entryPersonIds) : [])

  const open = rows.filter((r) => !r.group.archived)
  const archived = rows.filter((r) => r.group.archived)

  return (
    <>
      {current ? (
        <GroupDetail
          data={data}
          group={current}
          onClose={closeGroup}
          onEdit={() => setSheet({ kind: 'edit', id: current.id })}
          onSimplify={(simplify) => actions.onSimplify(current.id, simplify).ok}
          onArchive={(value) => actions.onArchive(current.id, value).ok}
          onDelete={() => actions.onDelete(current.id).ok}
        />
      ) : (
        <div className="mx-auto w-full max-w-xl pb-6">
          <h1 className="sr-only">{t.groups.tabsLabel}</h1>
          <Tabs label={t.groups.tabsLabel} tabs={tabs} value={tab} panelId="groups-panel" onChange={setTab} />

          <div id="groups-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === 'names' ? (
            <FriendsList people={data.people} onRename={actions.onRename} onGoToBill={actions.onGoToBill} />
          ) : (
          <>
          <div className="mb-3 flex justify-end">
            <button type="button" className="btn" onClick={() => setSheet({ kind: 'create' })}>
              <Plus aria-hidden size={18} />
              {t.groups.create}
            </button>
          </div>

          {open.length === 0 && archived.length === 0 ? (
            <EmptyState>{t.groups.empty}</EmptyState>
          ) : (
            <ul>
              {open.map((row) => (
                <GroupItem key={row.group.id} row={row} onOpen={openGroup} />
              ))}
            </ul>
          )}

          {archived.length > 0 && (
            <details className="group mt-3">
              <summary className="press flex min-h-11 cursor-pointer items-center gap-1">
                <ChevronDown aria-hidden size={16} className="group-open:rotate-180" />
                {t.groups.archivedCount(archived.length)}
              </summary>
              <ul>
                {archived.map((row) => (
                  <GroupItem key={row.group.id} row={row} onOpen={openGroup} />
                ))}
              </ul>
            </details>
          )}
          </>
          )}
          </div>
        </div>
      )}

      {sheet && (sheet.kind === 'create' || editing) && (
        <GroupSheet
          group={editing}
          people={pickable}
          lockedIds={locked}
          onAddFriend={(name) => {
            const result = actions.onAddPerson(name)
            return result.ok ? { id: result.value.id } : { error: t.groups.addFailed }
          }}
          onSave={(input) => {
            const result = editing ? actions.onUpdate(editing.id, input) : actions.onCreate(input)
            if (result.ok && !editing) window.setTimeout(() => openGroup(result.value.id), 0)
            return result.ok
          }}
          onClose={() => {
            setSheet(null)
            if (editing) focusAfterRender('group-edit')
          }}
        />
      )}
    </>
  )
}

function GroupItem({ row, onOpen }: { row: GroupRow; onOpen: (id: string) => void }) {
  const t = useT()
  const { group, members, owedToMe, iOwe, settled } = row
  return (
    <li className="border-b border-line">
      <button
        id={`group-${group.id}`}
        type="button"
        className="press flex min-h-16 w-full flex-wrap items-center gap-x-3 gap-y-1 py-2 text-left"
        onClick={() => onOpen(group.id)}
      >
        <span className="min-w-0 flex-[1_1_12rem]">
          <span className="block font-medium wrap-anywhere">{group.name || t.untitledGroup}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            {members
              .filter((p: Person) => !p.isMe)
              .map((p) => (
                <PersonChip key={p.id} person={p} />
              ))}
          </span>
        </span>
        {settled ? (
          <span className="flex flex-none items-center gap-1 text-paid">
            <Check aria-hidden size={18} />
            {t.cleared}
          </span>
        ) : (
          <span className="flex-none text-right">
            {owedToMe > 0 && (
              <span className="block">
                <span className="text-sm">{t.owesMe} </span>
                <span className="money text-debt">{formatBaht(owedToMe)}</span>
              </span>
            )}
            {iOwe > 0 && (
              <span className="block">
                <span className="text-sm">{t.iOwe} </span>
                <span className="money text-debt">{formatBaht(iOwe)}</span>
              </span>
            )}
          </span>
        )}
      </button>
    </li>
  )
}
