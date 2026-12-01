// When to nag about a backup. Pure: the caller supplies the clock.
import type { Settings } from './types'

export const BACKUP_AFTER_DAYS = 7
const DAY = 24 * 60 * 60 * 1000

export type BackupNag =
  /** Never backed up, and there is something to lose. */
  | { kind: 'never' }
  | { kind: 'stale'; days: number }

/**
 * Nothing is said until there is money in the app. A clock that is behind the
 * last backup counts as no time having passed.
 */
export function backupNag(settings: Pick<Settings, 'lastBackupAt'>, entryCount: number, now: number): BackupNag | null {
  const { lastBackupAt } = settings
  if (lastBackupAt === undefined) return entryCount > 0 ? { kind: 'never' } : null
  const elapsed = now - lastBackupAt
  return elapsed > BACKUP_AFTER_DAYS * DAY ? { kind: 'stale', days: Math.floor(elapsed / DAY) } : null
}

/** Whole days since the last backup, or null if there never was one. */
export function daysSinceBackup(settings: Pick<Settings, 'lastBackupAt'>, now: number): number | null {
  if (settings.lastBackupAt === undefined) return null
  return Math.max(0, Math.floor((now - settings.lastBackupAt) / DAY))
}

export const NAG_HIDDEN_FOR = DAY

/** "ซ่อนไว้ 1 วัน": hidden from the moment it was dismissed for a day. */
export const nagHidden = (hiddenAt: number | null, now: number): boolean =>
  hiddenAt !== null && now - hiddenAt >= 0 && now - hiddenAt < NAG_HIDDEN_FOR
