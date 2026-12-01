import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { computeBill } from '../domain/split'
import { PEOPLE, validBillDraft } from '../domain/testing/arbitraries'
import { newId } from './ids'
import { STORAGE_KEY, createRepository, type BillInput, type KeyValueStore, type LoanInput } from './repository'

function fakeStore(initial?: string) {
  const values = new Map<string, string>()
  if (initial !== undefined) values.set(STORAGE_KEY, initial)
  const state = { writes: 0, failWrites: false, failReads: false }
  const store: KeyValueStore = {
    getItem: (key) => {
      if (state.failReads) throw new Error('SecurityError')
      return values.get(key) ?? null
    },
    setItem: (key, value) => {
      if (state.failWrites) throw new Error('QuotaExceededError')
      state.writes += 1
      values.set(key, value)
    },
    removeItem: (key) => void values.delete(key),
  }
  return { store, state, raw: () => values.get(STORAGE_KEY) }
}

const input = (over: Partial<BillInput> = {}): BillInput => ({
  title: 'หมูกระทะ',
  date: '2026-11-27',
  items: [{ id: 'i1', name: 'หมู', price: 10050, sharedBy: ['me', 'p-1'] }],
  payers: { me: 10000, 'p-1': 50 },
  servicePct: 0,
  vat: false,
  discount: 0,
  ...over,
})

/** A saved store containing these people besides me. */
function storeWith(...ids: string[]) {
  const people = ['me', ...ids].map((id) => ({ id, name: id, isMe: id === 'me' }))
  return JSON.stringify({ data: { people, groups: [], entries: [], settings: { schemaVersion: 1 } } })
}

function setup(initial: string = storeWith('p-1')) {
  const fake = fakeStore(initial)
  return { ...fake, repo: createRepository(fake.store) }
}

/** Nothing stored yet, as on a new phone. */
function blank() {
  const fake = fakeStore()
  return { ...fake, repo: createRepository(fake.store) }
}

function loaded(repo: ReturnType<typeof createRepository>) {
  const result = repo.load()
  if (result.status !== 'ok') throw new Error(result.status)
  return result
}

describe('first run', () => {
  it('saves starting data with only me, once', () => {
    const { repo, state } = blank()
    expect(repo.initialize()).toMatchObject({ status: 'ok', firstRun: true, quarantine: [] })
    expect(repo.initialize()).toMatchObject({ status: 'ok', firstRun: false, quarantine: [] })
    expect(state.writes).toBe(1)
    expect(loaded(repo).data.people).toEqual([{ id: 'me', name: 'เรา', isMe: true }])
  })

  it('does not write while only loading', () => {
    const { repo, state } = blank()
    repo.load()
    expect(state.writes).toBe(0)
  })
})

describe('saveBill', () => {
  it('keeps which items follow the people on the bill', () => {
    const { repo, store } = setup()
    const items = [{ id: 'i1', name: 'หมู', price: 10050, sharedBy: ['me', 'p-1'], followsPeople: true }]
    expect(repo.saveBill(input({ items })).ok).toBe(true)
    expect(loaded(createRepository(store)).data.entries).toMatchObject([{ items }])
  })

  it('computes owed itself and survives a reload', () => {
    const { repo, store } = setup()
    const saved = repo.saveBill(input())
    if (!saved.ok) throw new Error(saved.reason)
    expect(saved.value.owed).toEqual({ me: 5025, 'p-1': 5025 })
    expect(loaded(createRepository(store)).data.entries).toEqual([saved.value])
    expect(loaded(repo).quarantine).toEqual([])
  })

  it('ignores an owed passed in by the caller', () => {
    const { repo } = setup()
    const sneaky = { ...input(), owed: { me: 0, 'p-1': 10050 } }
    const saved = repo.saveBill(sneaky)
    expect(saved.ok && saved.value.owed).toEqual({ me: 5025, 'p-1': 5025 })
  })

  it('edits in place, recalculating owed and keeping the id and position', () => {
    const { repo } = setup()
    const first = repo.saveBill(input())
    repo.saveBill(input({ title: 'second' }))
    if (!first.ok) throw new Error(first.reason)
    repo.saveBill(input({ id: first.value.id, servicePct: 10, payers: { me: 11055 } }))
    const list = loaded(repo).data.entries
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ id: first.value.id, servicePct: 10, owed: { me: 5528, 'p-1': 5527 } })
  })

  it('refuses people who do not exist, writing nothing', () => {
    const { repo, state } = setup()
    const items = [{ id: 'i1', name: 'หมู', price: 10050, sharedBy: ['me', 'p-1', 'p-ghost'] }]
    expect(repo.saveBill(input({ items }))).toEqual({
      ok: false,
      reason: 'unknown-person',
      personIds: ['p-ghost'],
    })
    expect(repo.saveBill(input({ payers: { me: 10000, 'p-other': 50 } }))).toMatchObject({
      reason: 'unknown-person',
      personIds: ['p-other'],
    })
    expect(state.writes).toBe(0)
  })

  it('keeps a groupId it does not know when a bill is edited', () => {
    const { repo } = setup()
    const first = repo.saveBill(input({ groupId: 'gone' }))
    if (!first.ok) throw new Error(first.reason)
    repo.saveBill(input({ id: first.value.id, groupId: first.value.groupId, title: 'edited' }))
    expect(loaded(repo).data.entries).toMatchObject([{ title: 'edited', groupId: 'gone' }])
  })

  it('refuses a bill that finalizeBill refuses, writing nothing', () => {
    const { repo, state } = setup()
    expect(repo.saveBill(input({ payers: { me: 1 } }))).toEqual({
      ok: false,
      reason: 'invalid-bill',
      issues: [{ type: 'payer-mismatch', difference: 10049 }],
    })
    expect(state.writes).toBe(0)
  })

  it('refuses what loading would reject', () => {
    const { repo, state } = setup()
    expect(repo.saveBill(input({ date: '2026-02-30' }))).toEqual({
      ok: false,
      reason: 'invalid-data',
      problems: ['date'],
    })
    expect(state.writes).toBe(0)
  })

  it('will not replace a loan that has the same id', () => {
    const loan = { kind: 'loan', id: 'x', date: '2026-11-01', lenderId: 'me', borrowerId: 'p-1', amount: 1 }
    const { repo } = setup(
      JSON.stringify({ data: { people: [], groups: [], entries: [loan], settings: { schemaVersion: 1 } } }),
    )
    expect(repo.saveBill(input({ id: 'x' }))).toEqual({
      ok: false,
      reason: 'invalid-data',
      problems: ['duplicate-id'],
    })
    expect(loaded(repo).data.entries).toEqual([loan])
  })

  it('reports a full storage and leaves the old data alone', () => {
    const { repo, state, raw } = setup()
    repo.saveBill(input())
    const before = raw()
    state.failWrites = true
    expect(repo.saveBill(input({ title: 'second' }))).toEqual({ ok: false, reason: 'write-failed' })
    expect(raw()).toBe(before)
  })

  it('never saves a bill that loading would set aside', () => {
    fc.assert(
      fc.property(validBillDraft, (draft) => {
        const { repo } = setup(storeWith(...PEOPLE.filter((id) => id !== 'me')))
        const saved = repo.saveBill({ ...draft, title: 't', date: '2026-01-01' })
        expect(saved.ok).toBe(true)
        const result = loaded(repo)
        expect(result.quarantine).toEqual([])
        expect(result.data.entries).toEqual([saved.ok && saved.value])
        const owed = Object.values(computeBill(draft).people).map((p) => p.owed)
        expect(Object.values((saved.ok && saved.value.owed) || {})).toEqual(owed)
      }),
    )
  })
})

describe('delete and friends', () => {
  it('deletes only the entry asked for', () => {
    const { repo } = setup()
    const first = repo.saveBill(input())
    const second = repo.saveBill(input({ title: 'second' }))
    const third = repo.saveBill(input({ title: 'third' }))
    if (!first.ok || !second.ok || !third.ok) throw new Error('save failed')
    expect(repo.deleteEntry(second.value.id)).toMatchObject({ ok: true })
    expect(loaded(repo).data.entries).toEqual([first.value, third.value])
  })

  it('changes nothing when asked to delete an unknown id', () => {
    const { repo } = setup()
    const saved = repo.saveBill(input())
    if (!saved.ok) throw new Error(saved.reason)
    repo.deleteEntry('b-nope')
    expect(loaded(repo).data.entries).toEqual([saved.value])
  })

  it('gives a new bill its own kind of id, under the one storage key', () => {
    const { repo } = setup()
    const saved = repo.saveBill(input())
    expect(saved.ok && saved.value.id).toMatch(/^b-[0-9a-f]{24}$/)
    // Renaming the key would make every saved bill vanish.
    expect(STORAGE_KEY).toBe('owlet:data')
  })

  it('adds a friend with a trimmed name and an id that sorts after "me"', () => {
    const { repo } = setup()
    const added = repo.addPerson('  ต้น ')
    if (!added.ok) throw new Error(added.reason)
    expect(added.value).toMatchObject({ name: 'ต้น', isMe: false })
    expect(added.value.id > 'me').toBe(true)
    expect(loaded(repo).data.people.map((p) => p.name)).toEqual(['me', 'p-1', 'ต้น'])
  })

  it('refuses a blank name', () => {
    const { repo } = setup()
    expect(repo.addPerson('   ')).toMatchObject({ ok: false, reason: 'invalid-data' })
  })

  it('stores a colour slot chosen when the friend is added', () => {
    const fake = fakeStore()
    const repo = createRepository(fake.store, () => 0)
    for (let i = 0; i < 31; i += 1) repo.addPerson(`f${i}`)
    const slots = loaded(repo).data.people.filter((p) => !p.isMe).map((p) => p.colorSlot)
    expect(slots.slice(0, 30)).toEqual(Array.from({ length: 30 }, (_, i) => i))
    expect(slots[30]).toBe(0)
  })

  it('renames a friend, keeping the colour and clearing the request for a name', () => {
    const lost = { id: 'p-1', name: '(ไม่ทราบชื่อ)', isMe: false, needsName: true, colorSlot: 7 }
    const { repo } = setup(
      JSON.stringify({ data: { people: [lost], groups: [], entries: [], settings: { schemaVersion: 1 } } }),
    )
    expect(repo.renamePerson('p-1', '  ต้น ')).toMatchObject({ ok: true })
    expect(loaded(repo).data.people[1]).toStrictEqual({ id: 'p-1', name: 'ต้น', isMe: false, colorSlot: 7 })
  })

  it.each([
    ['a blank name', 'p-1', '  ', { reason: 'invalid-data', problems: ['shape'] }],
    ['my own record', 'me', 'ชื่อใหม่', { reason: 'invalid-data', problems: ['me'] }],
    ['someone who does not exist', 'p-nope', 'ต้น', { reason: 'unknown-person', personIds: ['p-nope'] }],
  ])('refuses to rename with %s', (_, id, name, failure) => {
    const { repo, state } = setup()
    expect(repo.renamePerson(id, name)).toEqual({ ok: false, ...failure })
    expect(state.writes).toBe(0)
  })

  it('makes me, not a friend, take the leftover satang', () => {
    const friend = newId('p')
    const { people } = computeBill(
      input({ items: [{ id: 'i', name: 'x', price: 101, sharedBy: [friend, 'me'] }] }),
    )
    expect(people.me!.owed).toBe(51)
    expect(people[friend]!.owed).toBe(50)
  })

  it('makes ids that do not repeat and always have the same shape', () => {
    const made = Array.from({ length: 1000 }, () => newId('b'))
    expect(new Set(made).size).toBe(1000)
    expect(made.filter((id) => !/^b-[0-9a-f]{24}$/.test(id))).toEqual([])
  })
})

describe('loans, repayments and my PromptPay', () => {
  const lent = (over: Partial<LoanInput> = {}): LoanInput => ({
    date: '2026-11-29',
    lenderId: 'me',
    borrowerId: 'p-1',
    amount: 6000,
    ...over,
  })

  it('saves a loan with a new l- id and a trimmed note', () => {
    const { repo } = setup()
    const result = repo.saveLoan(lent({ note: '  ค่าแท็กซี่ ' }))
    if (!result.ok) throw new Error(result.reason)
    expect(result.value).toMatchObject({ kind: 'loan', amount: 6000, note: 'ค่าแท็กซี่' })
    expect(result.value.id).toMatch(/^l-[0-9a-f]{24}$/)
    expect(loaded(repo).data.entries).toEqual([result.value])
  })

  it('leaves out a blank note', () => {
    const { repo } = setup()
    const result = repo.saveLoan(lent({ note: '   ' }))
    expect(result.ok && 'note' in result.value).toBe(false)
  })

  it.each([
    ['a zero amount', lent({ amount: 0 }), { reason: 'invalid-data', problems: ['amount'] }],
    ['a fractional amount', lent({ amount: 1.5 }), { reason: 'invalid-data', problems: ['amount'] }],
    ['a date that does not exist', lent({ date: '2026-02-30' }), { reason: 'invalid-data', problems: ['date'] }],
    ['the same person on both sides', lent({ borrowerId: 'me' }), { reason: 'invalid-data', problems: ['shape'] }],
    ['someone who does not exist', lent({ borrowerId: 'p-nope' }), { reason: 'unknown-person', personIds: ['p-nope'] }],
  ])('refuses a loan with %s', (_, loan, failure) => {
    const { repo, state } = setup()
    expect(repo.saveLoan(loan)).toEqual({ ok: false, ...failure })
    expect(state.writes).toBe(0)
  })

  it('records a partial repayment as an r- Repay from them to me', () => {
    const { repo } = setup()
    repo.saveLoan(lent())
    const result = repo.recordRepayment('p-1', 2500, '2026-11-30')
    if (!result.ok) throw new Error(result.reason)
    expect(result.value).toHaveLength(1)
    expect(result.value[0]).toMatchObject({ kind: 'repay', fromId: 'p-1', toId: 'me', amount: 2500, date: '2026-11-30' })
    expect(result.value[0]!.id).toMatch(/^r-[0-9a-f]{24}$/)
    expect(loaded(repo).data.entries).toHaveLength(2)
  })

  it('records paying more than they owe', () => {
    const { repo } = setup()
    repo.saveLoan(lent())
    expect(repo.recordRepayment('p-1', 6001, '2026-11-30')).toMatchObject({ ok: true, value: [{ amount: 6001 }] })
  })

  it.each([['nothing', 0, { problem: 'not-positive', max: 6000 }]])('refuses to record a repayment of %s', (_, amount, failure) => {
    const { repo, state } = setup()
    repo.saveLoan(lent())
    const writes = state.writes
    expect(repo.recordRepayment('p-1', amount, '2026-11-30')).toEqual({
      ok: false,
      reason: 'invalid-repayment',
      ...failure,
    })
    expect(state.writes).toBe(writes)
  })

  it('refuses a repayment when nothing is owed, and one with a bad date', () => {
    const { repo } = setup()
    expect(repo.recordRepayment('p-1', 100, '2026-11-30')).toEqual({
      ok: false,
      reason: 'invalid-repayment',
      problem: 'nothing-owed',
      max: 0,
    })
    repo.saveLoan(lent())
    expect(repo.recordRepayment('p-1', 100, 'soon')).toEqual({ ok: false, reason: 'invalid-data', problems: ['date'] })
  })

  it('marks one friend paid for one bill, linked to it and in its group', () => {
    const { repo } = setup(storeWith('p-1', 'p-2'))
    const saved = repo.saveBill(
      input({
        groupId: 'g-trip',
        items: [{ id: 'i1', name: 'หมู', price: 900, sharedBy: ['me', 'p-1', 'p-2'] }],
        payers: { me: 900 },
      }),
    )
    if (!saved.ok) throw new Error(saved.reason)
    const result = repo.markBillPaid(saved.value.id, 'p-2', '2026-11-30')
    if (!result.ok) throw new Error(result.reason)
    expect(result.value).toMatchObject({
      kind: 'repay',
      fromId: 'p-2',
      toId: 'me',
      amount: 300,
      billId: saved.value.id,
      groupId: 'g-trip',
      date: '2026-11-30',
    })
    expect(repo.markBillPaid(saved.value.id, 'p-2', '2026-11-30')).toEqual({
      ok: false,
      reason: 'invalid-repayment',
      problem: 'nothing-owed',
      max: 0,
    })
  })

  it('marks paid what I owed a friend for a bill they paid, with no group', () => {
    const { repo } = setup()
    const saved = repo.saveBill(input({ payers: { 'p-1': 10050 } }))
    if (!saved.ok) throw new Error(saved.reason)
    const result = repo.markBillPaid(saved.value.id, 'p-1', '2026-11-30')
    expect(result.ok && result.value).toMatchObject({ fromId: 'me', toId: 'p-1', amount: 5025 })
    expect(result.ok && 'groupId' in result.value).toBe(false)
  })

  it('refuses to mark a bill paid with a bad date', () => {
    const { repo } = setup()
    const saved = repo.saveBill(input())
    if (!saved.ok) throw new Error(saved.reason)
    expect(repo.markBillPaid(saved.value.id, 'p-1', 'today')).toEqual({ ok: false, reason: 'invalid-data', problems: ['date'] })
  })

  it('deletes several entries in one write', () => {
    const { repo, state } = setup()
    const a = repo.saveLoan(lent())
    const b = repo.saveLoan(lent({ amount: 100 }))
    const c = repo.saveLoan(lent({ amount: 200 }))
    if (!a.ok || !b.ok || !c.ok) throw new Error('save')
    const writes = state.writes
    expect(repo.deleteEntries([a.value.id, c.value.id])).toMatchObject({ ok: true })
    expect(state.writes).toBe(writes + 1)
    expect(loaded(repo).data.entries.map((e) => e.id)).toEqual([b.value.id])
  })

  it('stores my PromptPay ID as digits, keeps other settings, and removes it', () => {
    const { repo } = setup(
      JSON.stringify({ data: { people: [], groups: [], entries: [], settings: { schemaVersion: 1, lastBackupAt: 9 } } }),
    )
    expect(repo.setPromptPayId('081-234-5678')).toMatchObject({ ok: true })
    expect(loaded(repo).data.settings).toEqual({ schemaVersion: 1, lastBackupAt: 9, myPromptPayId: '0812345678' })
    expect(repo.setPromptPayId(null)).toMatchObject({ ok: true })
    expect(loaded(repo).data.settings).toEqual({ schemaVersion: 1, lastBackupAt: 9 })
  })

  it('refuses an invalid PromptPay ID without writing', () => {
    const { repo, state } = setup()
    expect(repo.setPromptPayId('1234567890123')).toEqual({ ok: false, reason: 'invalid-data', problems: ['promptpay'] })
    expect(state.writes).toBe(0)
  })
})

describe('groups', () => {
  const trip = { name: '  ทริปเขาใหญ่ ', memberIds: ['p-1', 'p-1', 'p-2'] }

  it('creates a group: trimmed name, me first, each member once, written', () => {
    const { repo, state, raw } = setup(storeWith('p-1', 'p-2'))
    const result = repo.addGroup(trip)
    if (!result.ok) throw new Error(result.reason)
    expect(result.value).toMatchObject({ name: 'ทริปเขาใหญ่', memberIds: ['me', 'p-1', 'p-2'] })
    expect(result.value.id).toMatch(/^g-[0-9a-f]{24}$/)
    expect(result.data.groups).toEqual([result.value])
    expect(JSON.parse(raw()!).data.groups).toEqual([result.value])
    expect(state.writes).toBe(1)
  })

  it('refuses an empty name, or a member who does not exist, without writing', () => {
    const { repo, state } = setup()
    expect(repo.addGroup({ name: '   ', memberIds: ['p-1'] })).toEqual({
      ok: false,
      reason: 'invalid-data',
      problems: ['shape'],
    })
    expect(repo.addGroup({ name: 'x', memberIds: ['ghost'] })).toEqual({
      ok: false,
      reason: 'unknown-person',
      personIds: ['ghost'],
    })
    expect(state.writes).toBe(0)
  })

  it('renames a group and changes its members, keeping the rest', () => {
    const { repo } = setup(storeWith('p-1', 'p-2'))
    const made = repo.addGroup(trip)
    if (!made.ok) throw new Error(made.reason)
    repo.setGroupSimplify(made.value.id, true)
    const result = repo.updateGroup(made.value.id, { name: 'เขาใหญ่', memberIds: ['p-2'] })
    if (!result.ok) throw new Error(result.reason)
    expect(result.value).toEqual({ ...made.value, name: 'เขาใหญ่', memberIds: ['me', 'p-2'], simplify: true })
    expect(repo.updateGroup('nope', trip)).toEqual({ ok: false, reason: 'unknown-group' })
    expect(repo.updateGroup(made.value.id, { name: '', memberIds: [] })).toMatchObject({ ok: false })
  })

  it('turns simplify on and off', () => {
    const { repo } = setup(storeWith('p-1'))
    const made = repo.addGroup({ name: 'g', memberIds: ['p-1'] })
    if (!made.ok) throw new Error(made.reason)
    const on = repo.setGroupSimplify(made.value.id, true)
    expect(on.ok && on.value.simplify).toBe(true)
    const off = repo.setGroupSimplify(made.value.id, false)
    expect(off.ok && 'simplify' in off.value).toBe(false)
    expect(repo.setGroupSimplify('nope', true)).toEqual({ ok: false, reason: 'unknown-group' })
  })

  it('archives only a settled group, and brings it back any time', () => {
    const { repo } = setup(storeWith('p-1'))
    const made = repo.addGroup({ name: 'g', memberIds: ['p-1'] })
    if (!made.ok) throw new Error(made.reason)
    const id = made.value.id
    const loan = repo.saveLoan({ date: '2026-11-01', lenderId: 'me', borrowerId: 'p-1', amount: 500, groupId: id })
    expect(repo.setGroupArchived(id, true)).toEqual({ ok: false, reason: 'group-not-settled' })
    if (!loan.ok) throw new Error(loan.reason)
    repo.recordRepayment('p-1', 500, '2026-11-02')
    const archived = repo.setGroupArchived(id, true)
    expect(archived.ok && archived.value.archived).toBe(true)
    const back = repo.setGroupArchived(id, false)
    expect(back.ok && 'archived' in back.value).toBe(false)
  })
})

describe('deleting a group', () => {
  it('removes the group and keeps its entries, with no group, in the same order', () => {
    const { repo, raw } = setup(storeWith('p-1'))
    const g = repo.addGroup({ name: 'g', memberIds: ['p-1'] })
    const other = repo.addGroup({ name: 'other', memberIds: ['p-1'] })
    if (!g.ok || !other.ok) throw new Error('setup')
    const a = repo.saveLoan({ date: '2026-11-01', lenderId: 'me', borrowerId: 'p-1', amount: 500, groupId: g.value.id })
    const b = repo.saveLoan({ date: '2026-11-02', lenderId: 'me', borrowerId: 'p-1', amount: 700, groupId: other.value.id })
    if (!a.ok || !b.ok) throw new Error('setup')
    expect(repo.deleteGroup(g.value.id)).toMatchObject({ ok: true })
    const stored = JSON.parse(raw()!).data
    expect(stored.groups.map((x: { id: string }) => x.id)).toEqual([other.value.id])
    expect(stored.entries).toEqual([
      { kind: 'loan', id: a.value.id, date: '2026-11-01', lenderId: 'me', borrowerId: 'p-1', amount: 500 },
      b.value,
    ])
  })

  it('refuses a group that does not exist, without writing', () => {
    const { repo, state } = setup()
    expect(repo.deleteGroup('nope')).toEqual({ ok: false, reason: 'unknown-group' })
    expect(state.writes).toBe(0)
  })
})

describe('quarantined records', () => {
  const bad = { kind: 'bill', id: 'bad', title: 'ชาบู', date: 'nope', anything: [1, 2] }
  const stored = JSON.stringify({
    data: {
      people: [{ id: 'p-1', name: 'p-1', isMe: false }],
      groups: [],
      entries: [bad],
      settings: { schemaVersion: 1 },
    },
  })

  it('keep their raw data through later saves', () => {
    const { repo, raw } = setup(stored)
    repo.saveBill(input())
    repo.addPerson('มิว')
    repo.saveBill(input({ title: 'second' }))
    const result = loaded(repo)
    expect(result.data.entries).toHaveLength(2)
    expect(result.quarantine).toHaveLength(1)
    expect(result.quarantine[0]!.raw).toEqual(bad)
    expect(JSON.parse(raw()!).quarantine).toHaveLength(1)
  })

  it('stores a recreated person on the next save, once', () => {
    const loan = { kind: 'loan', id: 'l', date: '2026-11-01', lenderId: 'me', borrowerId: 'p-gone', amount: 5 }
    const { repo } = setup(
      JSON.stringify({
        data: { people: [{ id: 'p-1', name: 'p-1', isMe: false }], groups: [], entries: [loan], settings: { schemaVersion: 1 } },
      }),
    )
    expect(repo.saveBill(input())).toMatchObject({ ok: true })
    repo.saveBill(input({ title: 'second' }))
    const { data, quarantine } = loaded(repo)
    expect(data.people.filter((p) => p.id === 'p-gone')).toEqual([
      { id: 'p-gone', name: '(ไม่ทราบชื่อ)', isMe: false, needsName: true },
    ])
    expect(quarantine).toEqual([])
  })

  it('are not touched by just loading', () => {
    const { repo, raw } = setup(stored)
    repo.initialize()
    expect(raw()).toBe(stored)
  })
})

describe('a store that cannot be used', () => {
  const newer = JSON.stringify({ data: { settings: { schemaVersion: 99 } } })

  it.each([
    ['not JSON', '{oops', 'unreadable'],
    ['the wrong shape', '[1,2]', 'unreadable'],
    ['from a newer version', newer, 'newer-version'],
  ])('that is %s is never overwritten', (_, stored, status) => {
    const { repo, state, raw } = setup(stored)
    expect(repo.initialize()).toEqual({ status, raw: stored })
    for (const result of [repo.saveBill(input()), repo.addPerson('x'), repo.deleteEntry('x')]) {
      expect(result).toEqual({ ok: false, reason: 'store-unavailable' })
    }
    expect(state.writes).toBe(0)
    expect(raw()).toBe(stored)
    expect(repo.exportRaw()).toBe(stored)
  })

  it('that throws on reading is reported, not crashed on', () => {
    const { repo, state } = setup()
    state.failReads = true
    expect(repo.initialize()).toEqual({ status: 'unreadable', raw: '' })
    expect(repo.exportRaw()).toBe('')
  })

  it('has nothing to export before the first run', () => {
    expect(blank().repo.exportRaw()).toBe('')
  })

  it('can be reset', () => {
    const { repo, raw } = setup('{oops')
    repo.reset()
    expect(raw()).toBeUndefined()
    expect(repo.initialize()).toMatchObject({ status: 'ok', firstRun: true })
    expect(repo.exportRaw()).not.toBe('')
  })
})

describe('backup export and import', () => {
  const NOW = Date.UTC(2026, 12 - 1, 1, 6, 30)

  it('exports every record and saves the time with it, so the file carries the same time', () => {
    const { repo } = setup()
    const saved = repo.saveBill(input())
    if (!saved.ok) throw new Error(saved.reason)
    const out = repo.exportBackup(NOW)
    if (!out.ok) throw new Error(out.reason)
    expect(out.recorded).toBe(true)
    expect(out.data.settings.lastBackupAt).toBe(NOW)
    expect(loaded(repo).data.settings.lastBackupAt).toBe(NOW)
    expect(JSON.parse(out.text).data).toEqual(loaded(repo).data)
  })

  it('still hands over the file when the time cannot be saved', () => {
    const { repo, state } = setup()
    state.failWrites = true
    const out = repo.exportBackup(NOW)
    expect(out).toMatchObject({ ok: true, recorded: false })
    if (out.ok) expect(out.data.settings.lastBackupAt).toBeUndefined()
  })

  it('cannot export a store it cannot read', () => {
    expect(setup('{oops').repo.exportBackup(NOW)).toEqual({ ok: false, reason: 'store-unavailable' })
  })

  it('replaces everything with the file and sets aside nothing', () => {
    const source = setup()
    source.repo.saveBill(input())
    source.repo.addPerson('มด')
    const out = source.repo.exportBackup(NOW)
    if (!out.ok) throw new Error(out.reason)

    // A device with other data and a record that cannot be read.
    const broken = JSON.parse(storeWith('x-1', 'x-2'))
    broken.data.entries.push({ kind: 'bill', id: 'junk' })
    const target = setup(JSON.stringify(broken))
    expect(loaded(target.repo).quarantine).toHaveLength(1)

    expect(target.repo.importBackup(out.text)).toEqual({ ok: true, data: loaded(source.repo).data })
    const after = loaded(target.repo)
    expect(after.data).toEqual(loaded(source.repo).data)
    expect(after.quarantine).toEqual([])
  })

  it('leaves the device untouched when the file is refused', () => {
    const { repo, raw, state } = setup()
    const before = raw()
    const writes = state.writes
    expect(repo.importBackup('{oops')).toEqual({ ok: false, reason: 'not-json' })
    expect(raw()).toBe(before)
    expect(state.writes).toBe(writes)
  })

  it('says so when the device is too full to take the file', () => {
    const source = setup()
    const out = source.repo.exportBackup(NOW)
    if (!out.ok) throw new Error(out.reason)
    const target = setup()
    target.state.failWrites = true
    expect(target.repo.importBackup(out.text)).toEqual({ ok: false, reason: 'write-failed' })
  })
})

describe('renaming a friend stored first', () => {
  it('works when an imported file lists friends before me', () => {
    const people = [
      { id: 'p-1', name: 'ต้น', isMe: false },
      { id: 'me', name: 'เรา', isMe: true },
    ]
    const { repo } = setup(JSON.stringify({ data: { people, groups: [], entries: [], settings: { schemaVersion: 1 } } }))
    const renamed = repo.renamePerson('p-1', ' ต้นกล้า ')
    expect(renamed).toMatchObject({ ok: true, value: { id: 'p-1', name: 'ต้นกล้า' } })
    expect(loaded(repo).data.people.map((p) => p.name)).toEqual(['ต้นกล้า', 'เรา'])
  })
})
