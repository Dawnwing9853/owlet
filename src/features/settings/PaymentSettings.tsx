import { ImagePlus, Trash2, TriangleAlert } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import type { Settings } from '../../domain/types'
import type { SaveResult } from '../../storage/repository'
import { shrinkQrImage } from './qrImage'

interface Props {
  settings: Settings
  onSetPromptPay: (id: string | null) => SaveResult<Settings>
  onSetQr: (dataUrl: string | null) => SaveResult<Settings>
}

/** พร้อมเพย์ของเรา: the number for the reminder text, and my own bank QR to show. */
export function PaymentSettings({ settings, onSetPromptPay, onSetQr }: Props) {
  const [text, setText] = useState(settings.myPromptPayId ?? '')
  const [idError, setIdError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [qrError, setQrError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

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

  async function pick(picked: File | undefined) {
    if (!picked) return
    setBusy(true)
    setQrError(null)
    const url = await shrinkQrImage(picked)
    setBusy(false)
    if (url === null) return setQrError('ใช้รูปนี้ไม่ได้ ลองรูปที่เห็น QR ชัดๆ จากแอปธนาคาร')
    if (!onSetQr(url).ok) setQrError('บันทึกรูปไม่ได้ พื้นที่ในเครื่องอาจเต็ม')
  }

  return (
    <div className="space-y-8">
      <form className="space-y-2" onSubmit={saveId}>
        <label htmlFor="promptpay-id" className="block font-medium">
          เลขพร้อมเพย์ของเรา
        </label>
        <p className="text-sm">ไม่ใส่ก็ได้ ใช้ในข้อความทวงเงินเท่านั้น</p>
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

      <section className="space-y-2" aria-labelledby="qr-heading">
        <h2 id="qr-heading" className="font-medium">
          รูป QR ของเรา
        </h2>
        <p className="text-sm text-pretty">
          แคปรูป QR รับเงินจากแอปธนาคาร แล้วเพิ่มตรงนี้ ตอนทวงเงินแอปจะเปิดรูปนี้พร้อมยอดให้ รูปเก็บในเครื่องนี้เท่านั้น
        </p>
        {settings.myQrImage ? (
          <img
            src={settings.myQrImage}
            alt="QR พร้อมเพย์ของเรา"
            className="w-full max-w-64 rounded-xl border border-line bg-paper"
          />
        ) : (
          <p>ยังไม่มีรูป</p>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            void pick(event.target.files?.[0])
            event.target.value = ''
          }}
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" disabled={busy} onClick={() => file.current?.click()}>
            <ImagePlus aria-hidden size={18} />
            {busy ? 'กำลังเตรียมรูป…' : settings.myQrImage ? 'เปลี่ยนรูป' : 'เพิ่มรูป QR'}
          </button>
          {settings.myQrImage && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                if (!onSetQr(null).ok) setQrError('เอารูปออกไม่ได้ ลองใหม่อีกที')
              }}
            >
              <Trash2 aria-hidden size={18} />
              เอารูปออก
            </button>
          )}
        </div>
        {qrError && (
          <p className="attention text-sm" role="alert">
            <TriangleAlert aria-hidden size={16} />
            <span>{qrError}</span>
          </p>
        )}
      </section>
    </div>
  )
}
