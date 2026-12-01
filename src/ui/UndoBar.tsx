import { X } from 'lucide-react'
import { useEffect } from 'react'
import { useT } from '../i18n'

const SHOW_MS = 8000

/**
 * Sits above the nav after a change that is easy to take back. It leaves on its
 * own, and on any later change. Screen readers hear it as a status.
 */
export function UndoBar({
  message,
  onUndo,
  onDismiss,
}: {
  message: string
  onUndo: () => void
  onDismiss: () => void
}) {
  const t = useT()
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, SHOW_MS)
    return () => window.clearTimeout(timer)
  }, [message, onDismiss])

  return (
    <div
      className="above-nav bar-in fixed inset-x-0 z-10 border-t border-line bg-paper"
      role="status"
    >
      <div className="mx-auto flex max-w-xl items-center gap-2 py-1 pl-4 pr-1">
        <p className="min-w-0 flex-1 wrap-anywhere">{message}</p>
        <button type="button" className="btn btn-quiet" onClick={onUndo}>
          {t.undo}
        </button>
        <button type="button" className="btn btn-quiet btn-icon" aria-label={t.close} onClick={onDismiss}>
          <X aria-hidden size={18} />
        </button>
      </div>
    </div>
  )
}
