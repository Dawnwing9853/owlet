import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { PEOPLE, validBillDraft } from '../domain/testing/arbitraries'
import { MAX_BACKUP_BYTES, buildBackup, countData, readBackup } from './backup'
import { emptyData, type AppData } from './parse'
import { SCHEMA_VERSION } from './schema'

const NOW = Date.UTC(2026, 11, 1, 6, 30)

function sample(): AppData {
  const data = emptyData()
  data.people.push({ id: 'p1', name: 'ต้น', isMe: false, colorSlot: 3 }, { id: 'p2', name: 'ใบเตย', isMe: false })
  data.groups.push({ id: 'g1', name: 'ทริปเขาใหญ่', memberIds: ['me', 'p1'], createdAt: 5, simplify: true })
  data.entries.push(
    {
      kind: 'bill',
      id: 'b1',
      title: 'หมูกระทะ',
      date: '2026-11-27',
      groupId: 'g1',
      items: [{ id: 'i1', name: 'หมู', price: 10000, sharedBy: ['me', 'p1'] }],
      payers: { me: 10700 },
      servicePct: 0,
      vat: true,
      discount: 0,
      owed: { me: 5350, p1: 5350 },
    },
    { kind: 'loan', id: 'l1', date: '2026-11-28', lenderId: 'me', borrowerId: 'p2', amount: 5000, note: 'ค่าแท็กซี่' },
    { kind: 'repay', id: 'r1', date: '2026-11-29', fromId: 'p1', toId: 'me', amount: 5350, billId: 'b1' },
  )
  data.settings = { schemaVersion: SCHEMA_VERSION, myPromptPayId: '0812345678', lastBackupAt: NOW }
  return data
}

describe('the backup file', () => {
  it('is { schemaVersion, exportedAt, data }', () => {
    const file = JSON.parse(buildBackup(sample(), NOW))
    expect(Object.keys(file)).toEqual(['schemaVersion', 'exportedAt', 'data'])
    expect(file.schemaVersion).toBe(SCHEMA_VERSION)
    expect(file.exportedAt).toBe('2026-12-01T06:30:00.000Z')
    expect(Object.keys(file.data)).toEqual(['people', 'groups', 'entries', 'settings'])
  })

  it('imports back exactly as it was exported', () => {
    const data = sample()
    const read = readBackup(buildBackup(data, NOW))
    if (!read.ok) throw new Error(read.reason)
    expect(read.data).toEqual(data)
    expect(read.exportedAt).toBe('2026-12-01T06:30:00.000Z')
    // And again: a file made from what was read is the same file.
    expect(buildBackup(read.data, NOW)).toBe(buildBackup(data, NOW))
  })

  it('round-trips any set of valid bills', () => {
    fc.assert(
      fc.property(fc.array(validBillDraft, { maxLength: 6 }), (drafts) => {
        const data = emptyData()
        data.people.push(...PEOPLE.filter((id) => id !== 'me').map((id) => ({ id, name: id, isMe: false })))
        drafts.forEach((draft, index) => {
          const owed = Object.fromEntries(Object.keys(draft.payers).map((id) => [id, draft.payers[id]!]))
          data.entries.push({ kind: 'bill', id: `b${index}`, title: `t${index}`, date: '2026-11-27', ...draft, owed })
        })
        const read = readBackup(buildBackup(data, NOW))
        expect(read).toMatchObject({ ok: true })
        if (read.ok) expect(read.data).toEqual(data)
      }),
      { numRuns: 50 },
    )
  })

  it('counts bills, loans and repayments apart, friends without me, and groups', () => {
    expect(countData(sample())).toEqual({ bills: 1, moneyMoves: 2, people: 2, groups: 1 })
    expect(countData(emptyData())).toEqual({ bills: 0, moneyMoves: 0, people: 0, groups: 0 })
  })

  it('brings an older file up to date (a file with no exportedAt still reads)', () => {
    const text = JSON.stringify({ schemaVersion: SCHEMA_VERSION, data: sample() })
    expect(readBackup(text)).toMatchObject({ ok: true, exportedAt: null })
  })
})

describe('a file that is refused', () => {
  const file = (over: Record<string, unknown> = {}, data: Record<string, unknown> = {}) =>
    JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: 'x', data: { ...sample(), ...data }, ...over })

  it.each([
    ['not JSON', '{oops', 'not-json'],
    ['a list', '[1,2]', 'not-backup'],
    ['null', 'null', 'not-backup'],
    ['a number', '5', 'not-backup'],
    ['missing its version', JSON.stringify({ data: sample() }), 'not-backup'],
    ['without data', JSON.stringify({ schemaVersion: 1 }), 'not-backup'],
    ['with data that is not a store', JSON.stringify({ schemaVersion: 1, data: { people: [] } }), 'not-backup'],
    ['with a version that disagrees with its settings', file({ schemaVersion: 7 }), 'not-backup'],
    ['from a newer app', file({ schemaVersion: 99 }, { settings: { schemaVersion: 99 } }), 'newer-version'],
  ])('%s', (_, text, reason) => {
    expect(readBackup(text)).toEqual({ ok: false, reason })
  })

  it('whose settings carry a version that is not a whole number is not a backup', () => {
    expect(readBackup(file({ schemaVersion: 1 }, { settings: { schemaVersion: 1.5 } }))).toEqual({
      ok: false,
      reason: 'not-backup',
    })
  })

  it('that is too large is not even parsed', () => {
    expect(readBackup(' '.repeat(MAX_BACKUP_BYTES + 1))).toEqual({ ok: false, reason: 'too-large' })
  })

  it('with one bad record is refused whole, listing the record', () => {
    const data = sample()
    data.entries.push({ ...data.entries[0]!, id: 'bad', date: '2026-02-30' } as AppData['entries'][number])
    const read = readBackup(JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: 'x', data }))
    expect(read).toMatchObject({ ok: false, reason: 'has-problems' })
    if (read.ok || read.reason !== 'has-problems') throw new Error('expected problems')
    expect(read.problems).toHaveLength(1)
    expect(read.problems[0]).toMatchObject({ collection: 'entries', problems: ['date'] })
  })

  it('with a bad setting is refused too', () => {
    const data = sample()
    data.settings = { ...data.settings, myPromptPayId: 'abc' }
    expect(readBackup(JSON.stringify({ schemaVersion: SCHEMA_VERSION, data }))).toMatchObject({
      ok: false,
      reason: 'has-problems',
    })
  })
})
