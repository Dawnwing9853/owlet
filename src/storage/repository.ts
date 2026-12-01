// The only code that reads or writes localStorage.
import { pickColorSlot } from '../domain/colors'
import { entryPersonIds, groupDebts } from '../domain/ledger'
import { parsePromptPayId } from '../domain/promptpay'
import { openEntries } from '../domain/reminder'
import { planRepayment } from '../domain/repay'
import { finalizeBill, type BillIssue } from '../domain/split'
import type { Bill, Group, Loan, Person, PersonId, Repay, Satang, Settings } from '../domain/types'
import { buildBackup, readBackup, type BackupFailure } from './backup'
import { newId } from './ids'
import { emptyData, parseStore, type AppData, type Quarantined } from './parse'
import { ME_ID, entrySchema, personSchema, problemsOf, type Problem } from './schema'

export const STORAGE_KEY = 'owlet:data'

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type LoadResult =
  | { status: 'ok'; data: AppData; quarantine: Quarantined[]; firstRun: boolean }
  /** Nothing may be written over this. `raw` is for the recovery screen. */
  | { status: 'unreadable' | 'newer-version'; raw: string }

/** A bill as the form knows it. `owed` is deliberately not accepted. */
export type BillInput = Omit<Bill, 'kind' | 'id' | 'owed'> & { id?: string }

/** A loan as the form knows it. */
export type LoanInput = Omit<Loan, 'kind' | 'id'>

export type SaveFailure =
  | { ok: false; reason: 'invalid-bill'; issues: BillIssue[] }
  | { ok: false; reason: 'invalid-data'; problems: Problem[] }
  | { ok: false; reason: 'unknown-person'; personIds: PersonId[] }
  | { ok: false; reason: 'invalid-repayment'; problem: 'nothing-owed' | 'not-positive'; max: Satang }
  | { ok: false; reason: 'unknown-group' }
  /** Archiving needs every debt inside the group to be cleared first. */
  | { ok: false; reason: 'group-not-settled' }
  | { ok: false; reason: 'store-unavailable' }
  | { ok: false; reason: 'write-failed' }

/** What the group form holds. Members are friends who exist; I am always one. */
export interface GroupInput {
  name: string
  memberIds: PersonId[]
}

export type BackupExport =
  /** `recorded` is false when the time of this backup could not be saved. */
  { ok: true; text: string; data: AppData; recorded: boolean } | { ok: false; reason: 'store-unavailable' }

export type ImportResult = { ok: true; data: AppData } | BackupFailure | { ok: false; reason: 'write-failed' }

export type SaveResult<T> = { ok: true; value: T; data: AppData } | SaveFailure

/** `random` only breaks ties between equally used person colours. */
export function createRepository(store: KeyValueStore, random: () => number = Math.random) {
  function load(): LoadResult {
    let raw: string | null
    try {
      raw = store.getItem(STORAGE_KEY)
    } catch {
      return { status: 'unreadable', raw: '' }
    }
    if (raw === null) return { status: 'ok', data: emptyData(), quarantine: [], firstRun: true }

    let json: unknown
    try {
      json = JSON.parse(raw)
    } catch {
      return { status: 'unreadable', raw }
    }
    const result = parseStore(json)
    return result.status === 'ok' ? { ...result, firstRun: false } : { status: result.status, raw }
  }

  function write(data: AppData, quarantine: Quarantined[]): boolean {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify({ data, quarantine }))
      return true
    } catch {
      return false
    }
  }

  /** Re-reads before every change, so a stale copy never overwrites newer data. */
  function update<T>(change: (data: AppData) => { data: AppData; value: T } | SaveFailure): SaveResult<T> {
    const current = load()
    if (current.status !== 'ok') return { ok: false, reason: 'store-unavailable' }
    const next = change(current.data)
    if ('ok' in next) return next
    if (!write(next.data, current.quarantine)) return { ok: false, reason: 'write-failed' }
    return { ok: true, value: next.value, data: next.data }
  }

  function checkGroup(
    data: AppData,
    base: Pick<Group, 'id' | 'createdAt'> & Partial<Group>,
    input: GroupInput,
  ): Group | SaveFailure {
    const memberIds = [...new Set([ME_ID, ...input.memberIds])]
    const known = new Set(data.people.map((p) => p.id))
    const personIds = memberIds.filter((id) => !known.has(id))
    if (personIds.length > 0) return { ok: false, reason: 'unknown-person', personIds }
    const name = input.name.trim()
    if (name === '') return { ok: false, reason: 'invalid-data', problems: ['shape'] }
    const { name: _, memberIds: __, ...kept } = base
    return { ...kept, name, memberIds }
  }

  /** `change` returns the new group, or null when it must not be allowed. */
  function changeGroup(id: string, change: (group: Group, data: AppData) => Group | null): SaveResult<Group> {
    return update<Group>((data) => {
      const index = data.groups.findIndex((g) => g.id === id)
      if (index < 0) return { ok: false, reason: 'unknown-group' }
      const next = change(data.groups[index]!, data)
      if (next === null) return { ok: false, reason: 'group-not-settled' }
      return { data: { ...data, groups: data.groups.with(index, next) }, value: next }
    })
  }

  return {
    load,

    /** Loads, and on the very first run saves the starting data. */
    initialize(): LoadResult {
      const result = load()
      if (result.status === 'ok' && result.firstRun) write(result.data, result.quarantine)
      return result
    },

    /** The only way to save a bill. `owed` always comes from `finalizeBill`. */
    saveBill(input: BillInput): SaveResult<Bill> {
      const finalized = finalizeBill(input)
      if (!finalized.ok) return { ok: false, reason: 'invalid-bill', issues: finalized.issues }

      // Checked with the same schema as loading, so we never save what we'd reject.
      const checked = entrySchema.safeParse({ ...input, kind: 'bill', id: input.id ?? newId('b'), owed: finalized.owed })
      if (!checked.success) return { ok: false, reason: 'invalid-data', problems: problemsOf(checked.error) }
      const bill = checked.data as Bill

      return update<Bill>((data) => {
        // Only people who exist can be chosen. An unknown groupId is allowed, so
        // that editing a bill never drops what was stored.
        const known = new Set(data.people.map((p) => p.id))
        const personIds = entryPersonIds(bill).filter((id) => !known.has(id))
        if (personIds.length > 0) return { ok: false, reason: 'unknown-person', personIds }

        const index = data.entries.findIndex((e) => e.id === bill.id)
        if (index >= 0 && data.entries[index]!.kind !== 'bill') {
          return { ok: false, reason: 'invalid-data', problems: ['duplicate-id'] }
        }
        const entries = index < 0 ? [...data.entries, bill] : data.entries.with(index, bill)
        return { data: { ...data, entries }, value: bill }
      })
    },

    /** Lender and borrower must be two different people who exist. */
    saveLoan(input: LoanInput): SaveResult<Loan> {
      const { note, ...rest } = input
      const trimmed = note?.trim()
      const checked = entrySchema.safeParse({
        ...rest,
        ...(trimmed ? { note: trimmed } : {}),
        kind: 'loan',
        id: newId('l'),
      })
      if (!checked.success) return { ok: false, reason: 'invalid-data', problems: problemsOf(checked.error) }
      const loan = checked.data as Loan
      if (loan.amount <= 0) return { ok: false, reason: 'invalid-data', problems: ['amount'] }
      if (loan.lenderId === loan.borrowerId) return { ok: false, reason: 'invalid-data', problems: ['shape'] }
      return update<Loan>((data) => {
        const known = new Set(data.people.map((p) => p.id))
        const personIds = entryPersonIds(loan).filter((id) => !known.has(id))
        if (personIds.length > 0) return { ok: false, reason: 'unknown-person', personIds }
        return { data: { ...data, entries: [...data.entries, loan] }, value: loan }
      })
    },

    /**
     * Records money between me and one person, filed per group with the oldest
     * debt first (`planRepayment`). Planned on freshly loaded data.
     */
    recordRepayment(personId: PersonId, amount: Satang, date: string): SaveResult<Repay[]> {
      return update<Repay[]>((data) => {
        const plan = planRepayment(data.entries, data.groups, ME_ID, personId, amount)
        if (!plan.ok) return { ok: false, reason: 'invalid-repayment', problem: plan.reason, max: plan.max }
        const repays: Repay[] = []
        for (const part of plan.parts) {
          const checked = entrySchema.safeParse({ kind: 'repay', id: newId('r'), date, ...part })
          if (!checked.success) return { ok: false, reason: 'invalid-data', problems: problemsOf(checked.error) }
          repays.push(checked.data as Repay)
        }
        return { data: { ...data, entries: [...data.entries, ...repays] }, value: repays }
      })
    },

    /**
     * "จ่ายแล้ว" on one bill: records what is still open between me and this
     * person for that bill, linked to it, in the bill's group.
     */
    markBillPaid(billId: string, personId: PersonId, date: string): SaveResult<Repay> {
      return update<Repay>((data) => {
        const open = openEntries(data.entries, ME_ID, personId).find(
          (o) => o.entry.kind === 'bill' && o.entry.id === billId,
        )
        if (!open) return { ok: false, reason: 'invalid-repayment', problem: 'nothing-owed', max: 0 }
        const [fromId, toId] = open.open > 0 ? [personId, ME_ID] : [ME_ID, personId]
        const { groupId } = open.entry
        const checked = entrySchema.safeParse({
          kind: 'repay',
          id: newId('r'),
          date,
          fromId,
          toId,
          amount: Math.abs(open.open),
          billId,
          ...(groupId === undefined ? {} : { groupId }),
        })
        if (!checked.success) return { ok: false, reason: 'invalid-data', problems: problemsOf(checked.error) }
        const repay = checked.data as Repay
        return { data: { ...data, entries: [...data.entries, repay] }, value: repay }
      })
    },

    /** Me is always a member, and each member is listed once, in the order given. */
    addGroup(input: GroupInput): SaveResult<Group> {
      return update<Group>((data) => {
        const checked = checkGroup(data, { id: newId('g'), createdAt: Date.now() }, input)
        if ('ok' in checked) return checked
        return { data: { ...data, groups: [...data.groups, checked] }, value: checked }
      })
    },

    /** Renames a group and sets its members. Everything else about it stays. */
    updateGroup(id: string, input: GroupInput): SaveResult<Group> {
      return update<Group>((data) => {
        const index = data.groups.findIndex((g) => g.id === id)
        if (index < 0) return { ok: false, reason: 'unknown-group' }
        const checked = checkGroup(data, data.groups[index]!, input)
        if ('ok' in checked) return checked
        return { data: { ...data, groups: data.groups.with(index, checked) }, value: checked }
      })
    },

    /** "ลดจำนวนการโอน". Only changes how the group's debts are shown. */
    setGroupSimplify(id: string, simplify: boolean): SaveResult<Group> {
      return changeGroup(id, (group) => {
        const next = { ...group }
        if (simplify) next.simplify = true
        else delete next.simplify
        return next
      })
    },

    /**
     * Deletes a group. What was filed in it stays, as ไม่มีกลุ่ม: nothing is
     * deleted but the group itself.
     */
    deleteGroup(id: string): SaveResult<null> {
      return update<null>((data) => {
        if (!data.groups.some((g) => g.id === id)) return { ok: false, reason: 'unknown-group' }
        const entries = data.entries.map((entry) => {
          if (entry.groupId !== id) return entry
          const { groupId: _, ...rest } = entry
          return rest as typeof entry
        })
        return { data: { ...data, groups: data.groups.filter((g) => g.id !== id), entries }, value: null }
      })
    },

    /** Archiving needs the group to be settled; bringing it back never does. */
    setGroupArchived(id: string, archived: boolean): SaveResult<Group> {
      return changeGroup(id, (group, data) => {
        if (archived && groupDebts(data.entries, group).length > 0) return null
        const next = { ...group }
        if (archived) next.archived = true
        else delete next.archived
        return next
      })
    },

    /** Stores the digits only. `null` removes it. */
    setPromptPayId(input: string | null): SaveResult<Settings> {
      const parsed = input === null ? null : parsePromptPayId(input)
      if (input !== null && parsed === null) return { ok: false, reason: 'invalid-data', problems: ['promptpay'] }
      return update<Settings>((data) => {
        const { myPromptPayId: _, ...rest } = data.settings
        const settings: Settings = parsed ? { ...rest, myPromptPayId: parsed.value } : rest
        return { data: { ...data, settings }, value: settings }
      })
    },

    deleteEntry(id: string): SaveResult<null> {
      return this.deleteEntries([id])
    },

    /** Several at once, e.g. to undo one repayment that was filed in parts. */
    deleteEntries(ids: readonly string[]): SaveResult<null> {
      return update((data) => ({
        data: { ...data, entries: data.entries.filter((e) => !ids.includes(e.id)) },
        value: null,
      }))
    },

    addPerson(name: string): SaveResult<Person> {
      const checked = personSchema.safeParse({ id: newId('p'), name: name.trim(), isMe: false })
      if (!checked.success) return { ok: false, reason: 'invalid-data', problems: problemsOf(checked.error) }
      return update((data) => {
        // The colour is chosen once and stored, never picked while drawing.
        const person: Person = { ...checked.data, colorSlot: pickColorSlot(data.people, random) }
        return { data: { ...data, people: [...data.people, person] }, value: person }
      })
    },

    /** Renames a friend and clears `needsName`. My own record can't be renamed. */
    renamePerson(id: PersonId, name: string): SaveResult<Person> {
      if (id === ME_ID) return { ok: false, reason: 'invalid-data', problems: ['me'] }
      return update<Person>((data) => {
        const index = data.people.findIndex((p) => p.id === id)
        if (index < 0) return { ok: false, reason: 'unknown-person', personIds: [id] }
        const { needsName: _, ...person } = data.people[index]!
        const checked = personSchema.safeParse({ ...person, name: name.trim() })
        if (!checked.success) return { ok: false, reason: 'invalid-data', problems: problemsOf(checked.error) }
        return { data: { ...data, people: data.people.with(index, checked.data) }, value: checked.data }
      })
    },

    /**
     * The backup file, and the time of this backup saved with it, so a file
     * imported later brings back the same `lastBackupAt`. The file is made
     * even when the device is too full to save the time.
     */
    exportBackup(now: number): BackupExport {
      const current = load()
      if (current.status !== 'ok') return { ok: false, reason: 'store-unavailable' }
      const data: AppData = { ...current.data, settings: { ...current.data.settings, lastBackupAt: now } }
      const recorded = write(data, current.quarantine)
      return { ok: true, text: buildBackup(data, now), data: recorded ? data : current.data, recorded }
    },

    /**
     * Replaces everything on this device with the file, if the whole file
     * passes the checks. Anything set aside here is gone afterwards.
     */
    importBackup(text: string): ImportResult {
      const read = readBackup(text)
      if (!read.ok) return read
      if (!write(read.data, [])) return { ok: false, reason: 'write-failed' }
      return { ok: true, data: read.data }
    },

    /** Everything exactly as stored, for the recovery screen. */
    exportRaw(): string {
      try {
        return store.getItem(STORAGE_KEY) ?? ''
      } catch {
        return ''
      }
    },

    /** Deletes everything. The caller must have asked the owner first. */
    reset(): void {
      store.removeItem(STORAGE_KEY)
    },
  }
}

export type Repository = ReturnType<typeof createRepository>
