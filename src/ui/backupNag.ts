// When the backup reminder was last hidden. A preference of this device, so it
// lives in its own localStorage key and not in the backed-up data.
const KEY = 'owlet:backup-nag-hidden'

export function readNagHiddenAt(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

export function writeNagHiddenAt(now: number): void {
  try {
    localStorage.setItem(KEY, String(now))
  } catch {
    // It comes back next time the app opens; that is fine.
  }
}
