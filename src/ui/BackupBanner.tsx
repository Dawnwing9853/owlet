// Gentle reminder above the balances. Hidden for a day when dismissed.
import { CircleCheck, Download, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import type { BackupNag } from '../domain/backup'
import { useT } from '../i18n'

export function BackupBanner({
  nag,
  done,
  onBackUp,
  onDismiss,
}: {
  nag: BackupNag | null
  /** The file just saved. Replaces the reminder until it is closed. */
  done: { fileName: string; recorded: boolean } | null
  /** Saves the file. Returns false when it could not be made. */
  onBackUp: () => boolean
  onDismiss: () => void
}) {
  const t = useT()
  const [failed, setFailed] = useState(false)

  if (done) {
    return (
      <section className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-paper py-1 pl-3" aria-label={t.backup.bannerLabel}>
        <CircleCheck aria-hidden size={20} className="flex-none text-primary" />
        <p className="min-w-0 flex-1 wrap-anywhere" role="status">
          {done.recorded ? t.backup.exported(done.fileName) : t.backup.exportedNoTime(done.fileName)}
        </p>
        <button type="button" className="btn btn-quiet btn-icon" aria-label={t.close} onClick={onDismiss}>
          <X aria-hidden size={18} />
        </button>
      </section>
    )
  }
  if (!nag) return null

  return (
    <section className="mb-4 rounded-xl border border-line bg-paper p-3" aria-label={t.backup.bannerLabel}>
      <p className="attention">
        <TriangleAlert aria-hidden size={18} />
        <span>{nag.kind === 'never' ? t.backup.bannerNever : t.backup.bannerStale(nag.days)}</span>
      </p>
      {failed && (
        <p className="attention text-sm" role="alert">
          <TriangleAlert aria-hidden size={16} />
          <span>{t.backup.exportFailed}</span>
        </p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={() => setFailed(!onBackUp())}>
          <Download aria-hidden size={18} />
          {t.backup.backUpNow}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onDismiss}>
          {t.backup.dismiss}
        </button>
      </div>
    </section>
  )
}
