import { ArrowLeft, Archive, ArchiveRestore, Check, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { formatBaht } from '../../domain/money'
import type { Entry, Group } from '../../domain/types'
import type { AppData } from '../../storage/parse'
import { PersonChip } from '../../ui/PersonChip'
import { focusAfterRender } from '../../ui/focus'
import { formatDate } from '../../ui/format'
import { useExit } from '../../ui/useExit'
import { entryLabel } from '../balances/balances'
import { billTotal } from '../settings/history'
import { groupDebtRows, groupEntries } from './groups'
import { useT } from '../../i18n'

interface Props {
  data: AppData
  group: Group
  onClose: () => void
  onEdit: () => void
  /** Each returns false when it could not be saved. */
  onSimplify: (simplify: boolean) => boolean
  onArchive: (archived: boolean) => boolean
  onDelete: () => boolean
}

const amountOf = (entry: Entry) => (entry.kind === 'bill' ? billTotal(entry) : entry.amount)

export function GroupDetail({ data, group, onClose, onEdit, onSimplify, onArchive, onDelete }: Props) {
  const t = useT()
  const { leaving, leave } = useExit(onClose)
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  const members = group.memberIds.flatMap((id) => data.people.find((p) => p.id === id) ?? [])
  const debts = groupDebtRows(data.entries, group, data.people)
  const entries = groupEntries(data.entries, group.id)
  const simplified = group.simplify === true
  const settled = debts.length === 0

  function run(ok: boolean) {
    setFailed(!ok)
    return ok
  }

  return (
    <section className={`mx-auto w-full max-w-xl pb-6 ${leaving ? 'page-out' : 'page-in'}`} aria-labelledby="group-title">
      <button type="button" className="btn btn-quiet -ml-3" onClick={leave}>
        <ArrowLeft aria-hidden size={18} />
        {t.groups.back}
      </button>

      <h1 id="group-title" className="mt-1 text-xl font-medium wrap-anywhere">
        {group.name || t.untitledGroup}
      </h1>
      {group.archived && <p className="mt-1 text-sm">{t.groups.archivedNote}</p>}

      <div className="mt-3 flex flex-wrap gap-2" aria-label={t.groups.members}>
        {members.map((person) => (
          <PersonChip key={person.id} person={person} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button id="group-edit" type="button" className="btn" onClick={onEdit}>
          <Pencil aria-hidden size={18} />
          {t.groups.editMembers}
        </button>
      </div>

      {failed && (
        <p className="attention mt-3" role="alert">
          <TriangleAlert aria-hidden size={16} />
          <span>{t.saveFailed}</span>
        </p>
      )}

      <h2 className="section mt-6 text-lg font-medium">{t.groups.whoOwes}</h2>
      {settled ? (
        <p className="settle flex items-center gap-2 py-2 font-medium text-paid">
          <Check aria-hidden size={20} />
          {entries.length === 0 ? t.groups.emptyGroup : t.groups.allSettled}
        </p>
      ) : (
        <ul>
          {debts.map(({ from, to, amount }) => (
            <li key={`${from.id}-${to.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-2">
              <span className="flex min-w-0 flex-[1_1_12rem] flex-wrap items-center gap-2">
                <PersonChip person={from} />
                <span className="text-sm">{t.groups.owes}</span>
                <PersonChip person={to} />
              </span>
              <span className="money flex-none text-debt">{formatBaht(amount)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-start gap-3">
        <button
          id="group-simplify"
          type="button"
          role="switch"
          aria-checked={simplified}
          aria-describedby="group-simplify-help"
          className={`btn flex-none ${simplified ? 'btn-primary' : ''}`}
          onClick={() => run(onSimplify(!simplified))}
        >
          {simplified && <Check aria-hidden size={18} />}
          {t.groups.simplify}
        </button>
        <p id="group-simplify-help" className="min-w-0 flex-1 text-sm">
          {simplified
            ? t.groups.simplifyOn
            : t.groups.simplifyOff}
        </p>
      </div>

      <h2 className="section mt-6 text-lg font-medium">{t.groups.entriesHeading}</h2>
      {entries.length === 0 ? (
        <p className="py-3">{t.groups.noEntries}</p>
      ) : (
        <ul>
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 border-b border-line py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-medium wrap-anywhere">{entryLabel(entry, data.entries)}</span>
                <span className="block text-sm">{formatDate(entry.date)}</span>
              </span>
              <span className="money flex-none">{formatBaht(amountOf(entry))}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section mt-6 text-lg font-medium">{t.groups.archiveHeading}</h2>
      {group.archived ? (
        <button type="button" className="btn mt-2" onClick={() => run(onArchive(false))}>
          <ArchiveRestore aria-hidden size={18} />
          {t.groups.restore}
        </button>
      ) : !settled ? (
        <p className="py-2">{t.groups.notSettled}</p>
      ) : asking ? (
        <div className="mt-2 rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
          <p className="wrap-anywhere">{t.groups.archiveAsk(group.name)}</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (run(onArchive(true))) onClose()
              }}
            >
              {t.groups.archive}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setAsking(false)
                focusAfterRender('group-archive')
              }}
            >
              {t.cancel}
            </button>
          </div>
        </div>
      ) : (
        <button id="group-archive" type="button" className="btn mt-2" onClick={() => setAsking(true)}>
          <Archive aria-hidden size={18} />
          {t.groups.archiveThis}
        </button>
      )}

      <h2 className="section mt-6 text-lg font-medium">{t.groups.deleteHeading}</h2>
      {deleting ? (
        <div className="mt-2 rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
          <p className="wrap-anywhere">
            {t.groups.deleteAsk(group.name, entries.length)}
            {simplified && !settled && t.groups.deleteSimplifyNote}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (run(onDelete())) onClose()
              }}
            >
              {t.groups.deleteConfirm}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setDeleting(false)
                focusAfterRender('group-delete')
              }}
            >
              {t.cancel}
            </button>
          </div>
        </div>
      ) : (
        <button id="group-delete" type="button" className="btn mt-2" onClick={() => setDeleting(true)}>
          <Trash2 aria-hidden size={18} />
          {t.groups.deleteThis}
        </button>
      )}
    </section>
  )
}
