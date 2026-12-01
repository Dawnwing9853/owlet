import { describe, expect, it } from 'vitest'
import { backupNag, daysSinceBackup, nagHidden } from './backup'

const DAY = 24 * 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 1, 12)

describe('backupNag', () => {
  it('says nothing while the app holds no money', () => {
    expect(backupNag({}, 0, NOW)).toBeNull()
  })

  it('says "never" as soon as there is an entry and no backup', () => {
    expect(backupNag({}, 1, NOW)).toEqual({ kind: 'never' })
  })

  it('stays quiet up to exactly 7 days, then counts whole days', () => {
    expect(backupNag({ lastBackupAt: NOW - 7 * DAY }, 5, NOW)).toBeNull()
    expect(backupNag({ lastBackupAt: NOW - 7 * DAY - 1 }, 5, NOW)).toEqual({ kind: 'stale', days: 7 })
    expect(backupNag({ lastBackupAt: NOW - 9.9 * DAY }, 5, NOW)).toEqual({ kind: 'stale', days: 9 })
  })

  it('treats a clock behind the last backup as nothing having passed', () => {
    expect(backupNag({ lastBackupAt: NOW + 30 * DAY }, 5, NOW)).toBeNull()
  })
})

describe('daysSinceBackup', () => {
  it('is null when there never was a backup', () => {
    expect(daysSinceBackup({}, NOW)).toBeNull()
  })

  it('counts whole days and never goes below 0', () => {
    expect(daysSinceBackup({ lastBackupAt: NOW - 3.5 * DAY }, NOW)).toBe(3)
    expect(daysSinceBackup({ lastBackupAt: NOW - 1000 }, NOW)).toBe(0)
    expect(daysSinceBackup({ lastBackupAt: NOW + DAY }, NOW)).toBe(0)
  })
})

describe('nagHidden', () => {
  it('is hidden for a day after it was dismissed, then shows again', () => {
    expect(nagHidden(null, NOW)).toBe(false)
    expect(nagHidden(NOW, NOW)).toBe(true)
    expect(nagHidden(NOW - DAY + 1, NOW)).toBe(true)
    expect(nagHidden(NOW - DAY, NOW)).toBe(false)
  })

  it('shows again if the clock went back past the moment it was dismissed', () => {
    expect(nagHidden(NOW + 1, NOW)).toBe(false)
  })
})
