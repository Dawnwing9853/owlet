import { TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Settings } from '../../domain/types'
import type { SaveResult } from '../../storage/repository'
import { PromptPayQr } from '../../ui/PromptPayQr'
import { useT } from '../../i18n'

interface Props {
  settings: Settings
  onSetPromptPay: (id: string | null) => SaveResult<Settings>
}

/** พร้อมเพย์ของเรา: the number that the QR codes and the reminder text are made from. */
export function PaymentSettings({ settings, onSetPromptPay }: Props) {
  const t = useT()
  const [text, setText] = useState(settings.myPromptPayId ?? '')
  const [idError, setIdError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  function saveId(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    const result = onSetPromptPay(text.trim() === '' ? null : text)
    if (result.ok) return setSaved(true)
    setIdError(result.reason === 'invalid-data' ? t.payment.invalidId : t.saveFailed)
  }

  return (
    <div className="space-y-8">
      <form className="space-y-2" onSubmit={saveId}>
        <label htmlFor="promptpay-id" className="block font-medium">
          {t.payment.idLabel}
        </label>
        <p className="text-sm">{t.payment.idHint}</p>
        <input
          id="promptpay-id"
          className="field money"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          placeholder={t.payment.idPlaceholder}
          value={text}
          aria-invalid={idError !== null}
          aria-describedby={idError ? 'promptpay-error' : undefined}
          onChange={(event) => {
            setText(event.target.value)
            setIdError(null)
            setSaved(false)
          }}
        />
        {idError && (
          <p id="promptpay-error" className="attention text-sm" role="alert">
            <TriangleAlert aria-hidden size={16} />
            <span>{idError}</span>
          </p>
        )}
        <div className="flex items-center gap-3">
          <button type="submit" className="btn btn-primary">
            {t.save}
          </button>
          <p className="text-sm" role="status">
            {saved ? t.payment.saved : ''}
          </p>
        </div>
      </form>

      {settings.myPromptPayId && (
        <section className="space-y-2" aria-labelledby="qr-heading">
          <h2 id="qr-heading" className="font-medium">
            {t.payment.qrHeading}
          </h2>
          <p className="text-sm text-pretty">
            {t.payment.qrHint}
          </p>
          <PromptPayQr promptPayId={settings.myPromptPayId} size={160} />
        </section>
      )}
    </div>
  )
}
