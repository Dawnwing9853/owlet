import { formatBaht } from '../../domain/money'
import type { Person, Satang } from '../../domain/types'
import { Sheet } from '../../ui/Sheet'
import { closeSheet } from '../../ui/closeSheet'
import { PersonChip } from '../../ui/PersonChip'

interface Props {
  person: Person
  /** What they owe me. */
  amount: Satang
  /** My own bank QR, if I added one. */
  image?: string
  promptPayId?: string
  onGoToSettings: () => void
  onClose: () => void
}

/** The picture is the bank's QR as I added it. The app adds the name and amount. */
export function QrSheet({ person, amount, image, promptPayId, onGoToSettings, onClose }: Props) {
  return (
    <Sheet title="โอนมาที่นี่" titleId="qr-title" onClose={onClose}>
      {image ? (
        <div className="mt-3 flex flex-col items-center gap-3 text-center">
          <img src={image} alt="QR พร้อมเพย์ของเรา" className="w-full max-w-72 rounded-xl bg-paper" />
          <p className="flex flex-wrap items-center justify-center gap-2">
            <PersonChip person={person} /> ต้องโอน
          </p>
          <p className="money text-3xl font-semibold">{formatBaht(amount)}</p>
          <p className="text-sm text-pretty">
            QR จากแอปธนาคารไม่มียอดในตัว พิมพ์ยอดนี้ตอนสแกนนะ
            {promptPayId && <> หรือโอนพร้อมเพย์ <span className="money">{promptPayId}</span></>}
          </p>
        </div>
      ) : (
        <div className="my-3 space-y-3">
          <p>ยังไม่ได้เพิ่มรูป QR เพิ่มรูปจากแอปธนาคารได้ที่ตั้งค่า</p>
          <button type="button" className="btn" onClick={() => (onGoToSettings(), onClose())}>
            ไปตั้งค่า
          </button>
        </div>
      )}
      <button type="button" className="btn btn-quiet mt-3 w-full" onClick={closeSheet}>
        ปิด
      </button>
    </Sheet>
  )
}
