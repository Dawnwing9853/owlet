import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { useT } from '../i18n'

/** Dragged this far down (px), or flicked this fast (px/ms), and the sheet closes. */
const CLOSE_DISTANCE = 80
const CLOSE_SPEED = 0.6

/**
 * A bottom sheet. Closes with Esc, the backdrop's cancel, the chevron at the top,
 * a swipe down on the header, or `onClose`. The chevron means a long form never
 * needs scrolling down to reach "ยกเลิก".
 */
export function Sheet({
  title,
  titleId,
  children,
  onClose,
}: {
  title: string
  titleId: string
  children: ReactNode
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = useT()
  const drag = useRef<{ startY: number; startAt: number; pointerId: number } | null>(null)

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  const move = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current
    const element = dialog.current
    if (!start || !element) return
    const down = Math.max(0, event.clientY - start.startY)
    element.style.transform = `translateY(${down}px)`
  }

  const release = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current
    const element = dialog.current
    drag.current = null
    if (!start || !element) return
    const down = Math.max(0, event.clientY - start.startY)
    const speed = down / Math.max(1, event.timeStamp - start.startAt)
    element.style.transition = ''
    if (down > CLOSE_DISTANCE || (down > 20 && speed > CLOSE_SPEED)) {
      element.style.transform = ''
      element.close()
    } else {
      element.style.transform = ''
    }
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby={titleId} onClose={onClose}>
      <div
        className="sheet-head"
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('button')) return
          drag.current = { startY: event.clientY, startAt: event.timeStamp, pointerId: event.pointerId }
          event.currentTarget.setPointerCapture(event.pointerId)
          if (dialog.current) dialog.current.style.transition = 'none'
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <span className="sheet-grip" aria-hidden />
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="text-lg font-medium wrap-anywhere">
            {title}
          </h2>
          <button
            type="button"
            className="sheet-close"
            aria-label={t.close}
            onClick={(event) => event.currentTarget.closest('dialog')?.close()}
          >
            <ChevronDown aria-hidden size={24} />
          </button>
        </div>
      </div>
      {children}
    </dialog>
  )
}
