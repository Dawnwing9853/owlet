// The backup file: `{ schemaVersion, exportedAt, data }`. Reading one uses the
// same checks as loading from the device, but is stricter: a file with any
// record that fails is refused whole, because it would replace everything.
import type { AppData, Quarantined } from './parse'
import { parseStore } from './parse'
import { SCHEMA_VERSION } from './schema'

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024

export interface BackupCounts {
  bills: number
  /** Loans and repayments. */
  moneyMoves: number
  /** Friends; I am not counted. */
  people: number
  groups: number
}

export type BackupFailure =
  | { ok: false; reason: 'too-large' | 'not-json' | 'not-backup' | 'newer-version' }
  /** Some records failed the checks. They are listed so the owner can see why. */
  | { ok: false; reason: 'has-problems'; problems: Quarantined[] }

export type BackupRead = { ok: true; data: AppData; exportedAt: string | null; counts: BackupCounts } | BackupFailure

export function countData(data: AppData): BackupCounts {
  const bills = data.entries.filter((entry) => entry.kind === 'bill').length
  return {
    bills,
    moneyMoves: data.entries.length - bills,
    people: data.people.filter((person) => !person.isMe).length,
    groups: data.groups.length,
  }
}

/** The file's text. `exportedAt` is when it was made, as an ISO date and time. */
export function buildBackup(data: AppData, now: number): string {
  return JSON.stringify({ schemaVersion: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), data }, null, 2)
}

export function readBackup(text: string): BackupRead {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, reason: 'too-large' }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not-json' }
  }
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return { ok: false, reason: 'not-backup' }
  const { schemaVersion, exportedAt, data } = json as Record<string, unknown>
  if (typeof schemaVersion !== 'number') return { ok: false, reason: 'not-backup' }

  const result = parseStore({ data })
  if (result.status === 'newer-version') return { ok: false, reason: 'newer-version' }
  if (result.status === 'unreadable') return { ok: false, reason: 'not-backup' }
  // The two version numbers must agree, or the file was edited by hand.
  const settings = (data as { settings: { schemaVersion?: unknown } }).settings
  if (settings.schemaVersion !== schemaVersion) return { ok: false, reason: 'not-backup' }
  if (result.quarantine.length > 0) return { ok: false, reason: 'has-problems', problems: result.quarantine }
  return {
    ok: true,
    data: result.data,
    exportedAt: typeof exportedAt === 'string' ? exportedAt : null,
    counts: countData(result.data),
  }
}
