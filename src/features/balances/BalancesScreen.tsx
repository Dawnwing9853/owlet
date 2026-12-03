import { Check, ChevronDown, Plus, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { formatBaht } from '../../domain/money'
import type { Entry, Loan, Person, PersonId, Repay, Satang } from '../../domain/types'
import type { AppData } from '../../storage/parse'
import type { LoanInput, SaveResult } from '../../storage/repository'
import { PersonChip } from '../../ui/PersonChip'
import { Tabs } from '../../ui/Tabs'
import { UndoBar } from '../../ui/UndoBar'
import { focusAfterRender } from '../../ui/focus'
import { formatDate } from '../../ui/format'
import { billRows, personRows, totals, type BillRow } from './balances'
import { LoanSheet } from './LoanSheet'
import { PersonDetail } from './PersonDetail'
import { RepaySheet } from './RepaySheet'
import { personName, useT } from '../../i18n'
import { EmptyState } from '../../ui/EmptyState'

export interface BalancesActions {
  onRepay: (personId: PersonId, amount: Satang) => SaveResult<Repay[]>
  onMarkBillPaid: (billId: string, personId: PersonId) => SaveResult<Repay>
  onSaveLoan: (input: LoanInput) => SaveResult<Loan>
  onAddPerson: (name: string) => SaveResult<Person>
  onDeleteEntries: (ids: string[]) => SaveResult<null>
  onGoToBill: () => void
  onGoToSettings: () => void
}

type Tab = 'people' | 'bills'

type Sheet = { kind: 'repay' | 'loan'; personId?: PersonId } | null

export function BalancesScreen({ data, active, ...actions }: { data: AppData; active: boolean } & BalancesActions) {
  const t = useT()
  const tabs = [
    ['people', t.balances.tabPeople],
    ['bills', t.balances.tabBills],
  ] as const
  const [tab, setTab] = useState<Tab>('people')
  const [personId, setPersonId] = useState<PersonId | null>(null)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [undo, setUndo] = useState<{ message: string; ids: string[] } | null>(null)
  const [failed, setFailed] = useState(false)
  /** People just cleared stay in the list, marked, until the owner leaves the page. */
  const [lingering, setLingering] = useState<Person[]>([])
  const dismissUndo = useCallback(() => setUndo(null), [])

  const rows = personRows(data.entries, data.groups, data.people, 'me')
  const { owedToMe, iOwe } = totals(rows)
  const byId = new Map(data.people.map((p) => [p.id, p]))
  const person = personId === null ? null : byId.get(personId)
  const netOf = (id: PersonId) => rows.find((r) => r.person.id === id)?.net ?? 0

  // The system back button closes a person's page instead of leaving the app.
  useEffect(() => {
    const onPop = () => setPersonId(null)
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Leaving the page resets what belongs to this visit. Done while rendering,
  // the way React asks for state that follows a prop.
  const [wasActive, setWasActive] = useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (!active) {
      setLingering([])
      setUndo(null)
      setSheet(null)
      setPersonId(null)
    }
  }
  useEffect(() => {
    if (!active && history.state?.owletPerson) history.back()
  }, [active])

  function openPerson(id: PersonId) {
    history.pushState({ owletPerson: id }, '')
    setPersonId(id)
    setUndo(null)
    window.scrollTo({ top: 0 })
  }

  function closePerson() {
    const id = personId
    if (history.state?.owletPerson) history.back()
    setPersonId(null)
    if (id !== null) focusAfterRender(`person-${id}`)
  }

  /** Runs a change that can be taken back, and offers the way back. */
  function change<T extends Entry | Entry[]>(result: SaveResult<T>, message: string, who?: Person): boolean {
    if (!result.ok) {
      setFailed(true)
      return false
    }
    setFailed(false)
    const ids = [result.value].flat().map((e) => e.id)
    setUndo({ message, ids })
    if (who) setLingering((list) => (list.some((p) => p.id === who.id) ? list : [...list, who]))
    return true
  }

  function markPersonPaid(who: Person, net: Satang) {
    const amount = Math.abs(net)
    change(
      actions.onRepay(who.id, amount),
      net > 0
        ? t.balances.theyPaid(personName(who), formatBaht(amount))
        : t.balances.iPaidThem(personName(who), formatBaht(amount)),
      who,
    )
  }

  function markBillPaid(row: BillRow, who: Person, open: Satang) {
    const title = row.bill.title.trim() || t.untitledBill
    change(
      actions.onMarkBillPaid(row.bill.id, who.id),
      open > 0
        ? t.balances.theyPaidBill(personName(who), title, formatBaht(open))
        : t.balances.iPaidBill(personName(who), title, formatBaht(-open)),
    )
  }

  function undoLast() {
    if (!undo) return
    const result = actions.onDeleteEntries(undo.ids)
    if (!result.ok) return setFailed(true)
    setUndo(null)
    setFailed(false)
  }

  const listed = [
    ...rows.map((r) => ({ person: r.person, net: r.net })),
    ...lingering.filter((p) => !rows.some((r) => r.person.id === p.id)).map((p) => ({ person: p, net: 0 })),
  ]

  const sheetPerson = sheet?.personId === undefined ? null : (byId.get(sheet.personId) ?? null)

  return (
    <>
      {person && personId !== null ? (
        <PersonDetail
          data={data}
          person={person}
          net={netOf(person.id)}
          onClose={closePerson}
          onMarkPaid={() => markPersonPaid(person, netOf(person.id))}
          onRepay={() => setSheet({ kind: 'repay', personId: person.id })}
          onGoToSettings={actions.onGoToSettings}
          onLoan={() => setSheet({ kind: 'loan', personId: person.id })}
          onDeleteEntry={(entry) => {
            const result = actions.onDeleteEntries([entry.id])
            setFailed(!result.ok)
            return result.ok
          }}
        />
      ) : (
        <div className="mx-auto w-full max-w-xl pb-6">
          <h1 className="sr-only">{t.balances.heading}</h1>

          <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
            <div className="min-w-0">
              <p className="text-sm">{t.balances.othersOweMe}</p>
              <p key={owedToMe} className={`fade-in money text-2xl font-semibold wrap-anywhere whitespace-normal ${owedToMe > 0 ? 'text-debt' : ''}`}>
                {formatBaht(owedToMe)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-sm">{t.balances.iOweOthers}</p>
              <p key={iOwe} className={`fade-in money text-2xl font-semibold wrap-anywhere whitespace-normal ${iOwe > 0 ? 'text-debt' : ''}`}>
                {formatBaht(iOwe)}
              </p>
            </div>
          </div>

          {failed && (
            <p className="attention mb-3" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>{t.saveFailed}</span>
            </p>
          )}

          <Tabs label={t.balances.heading} tabs={tabs} value={tab} panelId="balances-panel" onChange={setTab} />

          <div id="balances-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
            {tab === 'people' ? (
              <PeopleList
                listed={listed}
                onOpen={openPerson}
                onMarkPaid={markPersonPaid}
                onLoan={() => setSheet({ kind: 'loan' })}
                onGoToBill={actions.onGoToBill}
              />
            ) : (
              <BillsList
                data={data}
                onMarkPaid={markBillPaid}
                onGoToBill={actions.onGoToBill}
              />
            )}
          </div>
        </div>
      )}

      {sheet?.kind === 'repay' && sheetPerson && (
        <RepaySheet
          person={sheetPerson}
          net={netOf(sheetPerson.id)}
          onRecord={(amount) => {
            const net = netOf(sheetPerson.id)
            const text =
              net > 0
                ? t.balances.theyRepaid(personName(sheetPerson), formatBaht(amount))
                : t.balances.iRepaid(personName(sheetPerson), formatBaht(amount))
            return change(actions.onRepay(sheetPerson.id, amount), text)
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'loan' && (
        <LoanSheet
          people={data.people}
          groups={data.groups.filter((g) => !g.archived)}
          personId={sheet.personId}
          onSave={(input) => {
            const who = byId.get(input.lenderId === 'me' ? input.borrowerId : input.lenderId)
            const name = who ? personName(who) : ''
            const text =
              input.lenderId === 'me' ? t.balances.iLent(name, formatBaht(input.amount)) : t.balances.iBorrowed(name, formatBaht(input.amount))
            return change(actions.onSaveLoan(input), text)
          }}
          onAddFriend={(name) => {
            const result = actions.onAddPerson(name)
            return result.ok ? { id: result.value.id } : { error: t.bill.addFriendFailed }
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {undo && active && <UndoBar message={undo.message} onUndo={undoLast} onDismiss={dismissUndo} />}
    </>
  )
}

function PeopleList({
  listed,
  onOpen,
  onMarkPaid,
  onLoan,
  onGoToBill,
}: {
  listed: { person: Person; net: Satang }[]
  onOpen: (id: PersonId) => void
  onMarkPaid: (person: Person, net: Satang) => void
  onLoan: () => void
  onGoToBill: () => void
}) {
  const t = useT()
  return (
    <>
      {listed.length === 0 ? (
        <EmptyState
          action={
            <button type="button" className="btn" onClick={onGoToBill}>
              {t.goToBill}
            </button>
          }
        >
          {t.balances.emptyPeople}
        </EmptyState>
      ) : (
        <ul>
          {listed.map(({ person, net }) => (
            <li key={person.id} className="flex min-h-16 flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-1.5">
              <button
                id={`person-${person.id}`}
                type="button"
                className="press flex min-h-11 min-w-0 flex-[1_1_13rem] items-center gap-3 py-1 text-left"
                aria-label={t.balances.rowAria(personName(person), net, formatBaht(Math.abs(net)))}
                onClick={() => onOpen(person.id)}
              >
                <span className="min-w-0 flex-1">
                  <PersonChip person={person} />
                </span>
                {net === 0 ? (
                  <span className="settle flex items-center gap-1 text-paid">
                    <Check aria-hidden size={18} />
                    {t.cleared}
                  </span>
                ) : (
                  <span className="flex-none text-right">
                    <span className="block">
                      <span className="mr-1.5 text-sm font-medium">{net > 0 ? t.owesMe : t.iOwe}</span>
                      <span key={net} className="fade-in money text-debt">
                        {formatBaht(Math.abs(net))}
                      </span>
                    </span>
                  </span>
                )}
              </button>
              {net !== 0 && (
                <button type="button" className="btn" aria-label={t.balances.paidAria(net > 0, personName(person))} onClick={() => onMarkPaid(person, net)}>
                  <Check aria-hidden size={18} />
                  {t.paid}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn mt-4" onClick={onLoan}>
        <Plus aria-hidden size={18} />
        {t.balances.addLoan}
      </button>
    </>
  )
}

function BillsList({
  data,
  onMarkPaid,
  onGoToBill,
}: {
  data: AppData
  onMarkPaid: (row: BillRow, person: Person, open: Satang) => void
  onGoToBill: () => void
}) {
  const t = useT()
  const { open, settled } = billRows(data.entries, data.people, 'me')

  if (open.length === 0 && settled.length === 0) {
    return (
      <EmptyState
        action={
          <button type="button" className="btn" onClick={onGoToBill}>
            {t.goToBill}
          </button>
        }
      >
        {t.balances.emptyBills}
      </EmptyState>
    )
  }

  return (
    <>
      {open.length === 0 && <p className="py-2">{t.balances.allCleared}</p>}
      <ul>
        {open.map((row) => (
          <BillItem key={row.bill.id} row={row} onMarkPaid={onMarkPaid} />
        ))}
      </ul>
      {settled.length > 0 && (
        <details className="group mt-3">
          <summary className="flex min-h-11 items-center gap-2">
            <ChevronDown aria-hidden size={16} className="group-open:rotate-180" />
            {t.balances.clearedBills(settled.length)}
          </summary>
          <ul>
            {settled.map((row) => (
              <BillItem key={row.bill.id} row={row} onMarkPaid={onMarkPaid} />
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

function BillItem({
  row,
  onMarkPaid,
}: {
  row: BillRow
  onMarkPaid: (row: BillRow, person: Person, open: Satang) => void
}) {
  const t = useT()
  return (
    <li className="border-b border-line py-2">
      <div className="flex items-baseline gap-3">
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-anywhere">{row.bill.title.trim() || t.untitledBill}</span>
          <span className="block text-sm">{formatDate(row.bill.date)}</span>
        </span>
        <span className="money">{formatBaht(row.total)}</span>
      </div>
      <ul className="mt-1">
        {row.people.map(({ person, open, owed, netted }) => (
          <li key={person.id} className="flex min-h-12 flex-wrap items-center gap-x-2 gap-y-1 py-0.5">
            <span className="min-w-0 flex-[1_1_6rem]">
              <PersonChip person={person} />
            </span>
            {open === 0 ? (
              <span className="settle flex-none text-right text-paid">
                <span className="flex items-center justify-end gap-1.5">
                  <Check aria-hidden size={18} />
                  <span>{netted ? t.balances.netted : t.paid}</span>
                  <span className="money">{formatBaht(Math.abs(owed))}</span>
                </span>
                {netted && <span className="block text-sm">{owed > 0 ? t.balances.nettedWithMine : t.balances.nettedWithTheirs}</span>}
              </span>
            ) : (
              <>
                <span className="flex-none text-right">
                  <span className="block">
                    <span className="mr-1.5 text-sm font-medium">{open > 0 ? t.owesMe : t.iOwe}</span>
                    <span key={open} className="fade-in money text-debt">
                      {formatBaht(Math.abs(open))}
                    </span>
                  </span>
                </span>
                <button
                  type="button"
                  className="btn"
                  aria-label={t.balances.paidBillAria(open > 0, personName(person), row.bill.title.trim() || t.untitledBill)}
                  onClick={() => onMarkPaid(row, person, open)}
                >
                  <Check aria-hidden size={18} />
                  {open > 0 ? t.paid : t.iPaid}
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </li>
  )
}
