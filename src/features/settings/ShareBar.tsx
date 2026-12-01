import { Check, Copy, ImageDown, MessageCircle } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { billShareText, lineShareUrl } from '../../domain/shareText'
import type { Bill, Person } from '../../domain/types'
import { copyText } from '../../ui/clipboard'
import { formatDate } from '../../ui/format'
import { receiptFileName, receiptImage, shareOrSaveImage } from '../../ui/shareImage'
import { useT } from '../../i18n'

/** The QR is bigger in the picture: it is often scanned from a screenshot in a chat. */
const PICTURE_QR = 120

type Status = { kind: 'copied' | 'copy-failed' | 'image-failed' } | { kind: 'saved'; file: string } | null

/**
 * Share one saved bill: its text (copied, or sent on LINE) and its receipt as a
 * picture. `receipt` draws the same receipt that is on screen; it is drawn once
 * more out of sight, without the expand arrows, while the picture is made.
 */
export function ShareBar({
  bill,
  people,
  promptPayId,
  receipt,
}: {
  bill: Bill
  people: Person[]
  promptPayId: string | undefined
  receipt: (qrSize?: number) => ReactNode
}) {
  const t = useT()
  const [status, setStatus] = useState<Status>(null)
  const [making, setMaking] = useState(false)
  const stage = useRef<HTMLDivElement>(null)

  const text = () => billShareText(bill, people, formatDate(bill.date), promptPayId)

  async function copy() {
    setStatus({ kind: (await copyText(text())) ? 'copied' : 'copy-failed' })
  }

  useEffect(() => {
    if (!making) return
    let stale = false
    void (async () => {
      try {
        // Two frames, so the hidden receipt has really been laid out.
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        const blob = await receiptImage(stage.current!.firstElementChild as HTMLElement)
        const file = receiptFileName(bill.title, bill.date)
        const result = await shareOrSaveImage(blob, file)
        if (!stale) setStatus(result === 'saved' ? { kind: 'saved', file } : null)
      } catch {
        if (!stale) setStatus({ kind: 'image-failed' })
      } finally {
        if (!stale) setMaking(false)
      }
    })()
    return () => {
      stale = true
    }
  }, [making, bill.title, bill.date])

  const message =
    status?.kind === 'copied'
      ? t.sharing.copied
      : status?.kind === 'copy-failed'
        ? t.sharing.copyFailed
        : status?.kind === 'image-failed'
          ? t.sharing.imageFailed
          : status?.kind === 'saved'
            ? t.sharing.imageSaved(status.file)
            : ''

  return (
    <section className="space-y-2 pb-3" aria-label={t.sharing.heading}>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => void copy()}>
          {status?.kind === 'copied' ? <Check aria-hidden size={18} /> : <Copy aria-hidden size={18} />}
          {status?.kind === 'copied' ? t.sharing.copied : t.sharing.copyText}
        </button>
        <a className="btn" href={lineShareUrl(text())} target="_blank" rel="noopener noreferrer">
          <MessageCircle aria-hidden size={18} />
          {t.sharing.line}
        </a>
        <button
          type="button"
          className="btn"
          disabled={making}
          onClick={() => {
            setStatus(null)
            setMaking(true)
          }}
        >
          <ImageDown aria-hidden size={18} />
          {making ? t.sharing.imageBusy : t.sharing.image}
        </button>
      </div>
      <p className="text-sm wrap-anywhere" role="status">
        {status?.kind === 'copied' ? '' : message}
      </p>

      {making && (
        // Out of sight, but laid out at a fixed width so the picture is the same on every phone.
        <div ref={stage} aria-hidden inert className="pointer-events-none fixed top-0 -left-[9999px] w-[380px] [&_summary_svg]:hidden">
          <div className="bg-bg p-3">{receipt(PICTURE_QR)}</div>
        </div>
      )}
    </section>
  )
}
