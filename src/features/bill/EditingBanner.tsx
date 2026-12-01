import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { focusAfterRender } from '../../ui/focus'
import { useT } from '../../i18n'

/** Says which saved bill is open, and lets the owner stop without saving. */
export function EditingBanner({
  title,
  changed,
  onStop,
}: {
  title: string
  changed: boolean
  onStop: () => void
}) {
  const [asking, setAsking] = useState(false)
  const t = useT()

  return (
    <div className="mb-3 rounded-xl border-2 border-primary bg-paper py-1 pr-1 pl-3">
      <div className="flex items-center gap-2">
        <Pencil aria-hidden size={18} className="flex-none" />
        <p className="min-w-0 flex-1 wrap-anywhere">{t.editing.banner(title)}</p>
        {!asking && (
          <button
            id="stop-editing"
            type="button"
            className="btn btn-quiet"
            onClick={() => (changed ? setAsking(true) : onStop())}
          >
            {t.editing.stop}
          </button>
        )}
      </div>
      {asking && (
        <div className="pb-2" role="alert">
          <p>{t.editing.discardAsk}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn" onClick={onStop}>
              {t.editing.discard}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setAsking(false)
                focusAfterRender('stop-editing')
              }}
            >
              {t.keepEditing}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
