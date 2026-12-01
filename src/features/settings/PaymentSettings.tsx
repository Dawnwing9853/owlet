import { TriangleAlert } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Settings } from '../../domain/types'
import type { SaveResult } from '../../storage/repository'
import { PromptPayQr } from '../../ui/PromptPayQr'

interface Props {
  settings: Settings
  onSetPromptPay: (id: string | null) => SaveResult<Settings>
}

/** พร้อมเพย์ของเรา: the number that the QR codes and the reminder text are made from. */
export function PaymentSettings({ settings, onSetPromptPay }: Props) {
  const [text, setText] = useState(settings.myPromptPayId ?? '')
  const [idError, setIdError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  function saveId(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    const result = onSetPromptPay(text.trim() === '' ? null : text)
    if (result.ok) return setSaved(true)
    setIdError(
      result.reason === 'invalid-data'
        ? 'เลขไม่ถูก ใส่เบอร์ 10 หลัก เลขบัตรประชาชน 13 หลัก หรือ e-wallet 15 หลัก'
        : 'บันทึกไม่ได้ ลองใหม่อีกที',
    )
  }

  return (
    <div className="space-y-8">
      <form className="space-y-2" onSubmit={saveId}>
        <label htmlFor="promptpay-id" className="block font-medium">
          เลขพร้อมเพย์ของเรา
        </label>
        <p className="text-sm">ใช้สร้าง QR รับเงินกับข้อความทวงเงิน ใส่เบอร์โทรที่ผูกกับพร้อมเพย์ได้เลย</p>
        <input
          id="promptpay-id"
          className="field money"
          inputMode="numeric"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="เบอร์โทร หรือเลขบัตรประชาชน"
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
            บันทึก
          </button>
          <p className="text-sm" role="status">
            {saved ? 'บันทึกแล้ว' : ''}
          </p>
        </div>
      </form>

      {settings.myPromptPayId && (
        <section className="space-y-2" aria-labelledby="qr-heading">
          <h2 id="qr-heading" className="font-medium">
            QR ที่เพื่อนจะเห็น
          </h2>
          <p className="text-sm text-pretty">
            แอปสร้างให้จากเลขนี้ในเครื่องเลย ไม่ส่งเลขออกไปไหน ในหน้าเพื่อนที่ติดเรา QR จะมียอดใส่ไว้ให้ สแกนแล้วแอปธนาคารขึ้นยอดเอง
          </p>
          <PromptPayQr promptPayId={settings.myPromptPayId} size={160} />
        </section>
      )}
    </div>
  )
}
