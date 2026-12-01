// Draws a PromptPay payload as a QR code. Everything happens on this phone.
import QRCode from 'qrcode'
import { buildPromptPayPayload } from '../domain/promptpay'
import type { Satang } from '../domain/types'

export interface QrMatrix {
  /** Modules per side, without the quiet zone. */
  size: number
  /** Row by row, true = dark. */
  dark: boolean[]
}

/** Error correction M: a screenshot or a smudge still scans. */
export function qrMatrix(text: string): QrMatrix {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' })
  return { size: modules.size, dark: Array.from(modules.data, (bit) => bit === 1) }
}

/** The payload for my PromptPay ID. With an amount, the bank app fills it in. */
export function promptPayMatrix(promptPayId: string, amount?: Satang): QrMatrix {
  return qrMatrix(buildPromptPayPayload(promptPayId, amount))
}

/** One SVG path: a unit square per dark module. */
export function qrPath({ size, dark }: QrMatrix): string {
  let path = ''
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (dark[y * size + x]) path += `M${x} ${y}h1v1h-1z`
    }
  }
  return path
}
