// Shown instead of a blank page when the data can't be used or the app crashes.
import { Download, RotateCw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { focusAfterRender } from './focus'
import { useT } from '../i18n'

const TEXT = {
  unreadable: ['unreadableTitle', 'unreadableBody'],
  'newer-version': ['newerTitle', 'newerBody'],
  crash: ['crashTitle', 'crashBody'],
} as const

export function RecoveryScreen({
  reason,
  onExport,
  onReset,
}: {
  reason: keyof typeof TEXT
  onExport: () => void
  onReset: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const t = useT()

  return (
    <main className="mx-auto max-w-md space-y-4 px-4 py-10">
      <div>
        <h1 className="text-xl font-medium">{t.recovery[TEXT[reason][0]]}</h1>
        <p>{t.recovery[TEXT[reason][1]]}</p>
      </div>
      <div className="flex flex-col gap-2">
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          <RotateCw aria-hidden size={18} />
          {t.recovery.reload}
        </button>
        <button type="button" className="btn" onClick={onExport}>
          <Download aria-hidden size={18} />
          {t.recovery.exportRaw}
        </button>
      </div>

      <div className="section">
        {confirming ? (
          <div className="space-y-2" role="alert">
            <p className="font-medium">
              {t.recovery.wipeAsk} <span className="whitespace-nowrap">{t.cannotUndo}</span>
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn" onClick={onReset}>
                {t.recovery.wipeAll}
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                autoFocus
                onClick={() => {
                  setConfirming(false)
                  focusAfterRender('reset-app')
                }}
              >
                {t.cancel}
              </button>
            </div>
          </div>
        ) : (
          <button id="reset-app" type="button" className="btn btn-quiet -ml-3.5" onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden size={18} />
            {t.recovery.reset}
          </button>
        )}
      </div>
    </main>
  )
}
