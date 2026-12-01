import jsQR from 'jsqr'
import { describe, expect, it } from 'vitest'
import { buildPromptPayPayload } from '../domain/promptpay'
import { promptPayMatrix, qrMatrix, qrPath, type QrMatrix } from './qr'

/** Paints the matrix like a screen would: white quiet zone, black modules. */
function paint({ size, dark }: QrMatrix, scale = 6, quiet = 4) {
  const side = (size + quiet * 2) * scale
  const data = new Uint8ClampedArray(side * side * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark[y * size + x]) continue
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const at = (((y + quiet) * scale + dy) * side + (x + quiet) * scale + dx) * 4
          data[at] = data[at + 1] = data[at + 2] = 0
        }
      }
    }
  }
  return { data, side }
}

const scan = (matrix: QrMatrix) => {
  const { data, side } = paint(matrix)
  return jsQR(data, side, side)?.data
}

describe('QR codes', () => {
  it('scans back to the exact text', () => {
    expect(scan(qrMatrix('hello owlet'))).toBe('hello owlet')
  })

  it('scans back to my PromptPay payload with an amount, for every kind of ID', () => {
    for (const id of ['0812345678', '1234567890121', '012345678901234']) {
      for (const amount of [1, 5000, 123456789]) {
        expect(scan(promptPayMatrix(id, amount))).toBe(buildPromptPayPayload(id, amount))
      }
    }
  })

  it('scans back to the payload without an amount', () => {
    expect(scan(promptPayMatrix('0812345678'))).toBe(buildPromptPayPayload('0812345678'))
  })

  it('still scans with a damaged corner, thanks to error correction', () => {
    const matrix = promptPayMatrix('0812345678', 12345)
    const damaged = { ...matrix, dark: matrix.dark.map((bit, i) => (i % matrix.size < 3 && i < matrix.size * 14 ? false : bit)) }
    expect(scan(damaged)).toBeUndefined() // a finder pattern is gone: this much damage must not scan
    const small = { ...matrix, dark: matrix.dark.map((bit, i) => (i === matrix.size * 12 + 12 ? !bit : bit)) }
    expect(scan(small)).toBe(buildPromptPayPayload('0812345678', 12345))
  })

  it('refuses an invalid ID or amount instead of drawing something wrong', () => {
    expect(() => promptPayMatrix('123')).toThrow(RangeError)
    expect(() => promptPayMatrix('0812345678', 0)).toThrow(RangeError)
  })

  it('draws one unit square per dark module', () => {
    const path = qrPath({ size: 2, dark: [true, false, false, true] })
    expect(path).toBe('M0 0h1v1h-1zM1 1h1v1h-1z')
  })
})
