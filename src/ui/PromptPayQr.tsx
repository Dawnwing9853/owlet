import { useMemo } from 'react'
import { formatBaht } from '../domain/money'
import { isAmount } from '../domain/money'
import { parsePromptPayId } from '../domain/promptpay'
import type { Satang } from '../domain/types'
import { promptPayMatrix, qrPath } from './qr'
import { useT } from '../i18n'

/** Quiet zone, in modules. A scanner needs it, and it is why the QR sits on white. */
const QUIET = 4

interface Props {
  promptPayId: string
  /** What to pay. Left out: the bank app asks. */
  amount?: Satang
  /** Side in px. */
  size?: number
  className?: string
}

/** My PromptPay as a QR, black on white whatever the page colour. */
export function PromptPayQr({ promptPayId, amount, size = 96, className = '' }: Props) {
  const t = useT()
  const valid = parsePromptPayId(promptPayId) !== null && (amount === undefined || (isAmount(amount) && amount > 0))
  const matrix = useMemo(() => (valid ? promptPayMatrix(promptPayId, amount) : null), [valid, promptPayId, amount])
  if (!matrix) return null
  const side = matrix.size + QUIET * 2
  return (
    <svg
      role="img"
      aria-label={amount === undefined ? t.qr.mine : t.qr.forAmount(formatBaht(amount))}
      viewBox={`${-QUIET} ${-QUIET} ${side} ${side}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={`flex-none rounded-lg bg-white ${className}`}
    >
      <path d={qrPath(matrix)} fill="#000" />
    </svg>
  )
}
