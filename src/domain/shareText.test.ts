import { describe, expect, it } from 'vitest'
import { setLang } from '../i18n'
import { billShareText, lineShareUrl } from './shareText'
import type { Bill, Person } from './types'

const people: Person[] = [
  { id: 'me', name: 'เรา', isMe: true },
  { id: 'p1', name: 'ต้น', isMe: false },
  { id: 'p2', name: 'ใบเตย', isMe: false },
  { id: 'p3', name: 'มด', isMe: false },
  // In the app but not in this bill.
  { id: 'p4', name: 'ฟ้า', isMe: false },
]

const bill: Bill = {
  kind: 'bill',
  id: 'b1',
  title: ' หมูกระทะ ',
  date: '2026-11-27',
  items: [],
  payers: { me: 120000 },
  servicePct: 0,
  vat: false,
  discount: 0,
  owed: { me: 30000, p1: 24000, p2: 66000, p3: 0 },
}

describe('billShareText', () => {
  it('lists title, total, each person who owes something, and my PromptPay', () => {
    expect(billShareText(bill, people, '27 พ.ย. 2026', '0812345678')).toBe(
      [
        'หมูกระทะ · 27 พ.ย. 2026',
        'ยอดสุทธิ ฿1,200.00',
        'เรา ฿300.00',
        'ต้น ฿240.00',
        'ใบเตย ฿660.00',
        'โอนพร้อมเพย์ 0812345678 ได้เลย',
      ].join('\n'),
    )
  })

  it('leaves the PromptPay line out when none is set, and names an untitled bill', () => {
    const text = billShareText({ ...bill, title: '  ' }, people, '27 พ.ย. 2026')
    expect(text.split('\n')[0]).toBe('บิลไม่มีชื่อ · 27 พ.ย. 2026')
    expect(text).not.toContain('พร้อมเพย์')
  })

  it('follows the language', () => {
    setLang('en')
    try {
      const text = billShareText(bill, people, '27 Nov 2026', '0812345678')
      const lines = text.split('\n')
      expect(lines[1]).toBe('Total ฿1,200.00')
      expect(lines[2]).toBe('Me ฿300.00')
      expect(lines.at(-1)).toBe('You can pay by PromptPay to 0812345678')
    } finally {
      setLang('th')
    }
  })
})

describe('lineShareUrl', () => {
  it('puts the encoded text, line breaks included, after the path', () => {
    const url = lineShareUrl('a b\nc&d=é')
    expect(url).toBe('https://line.me/R/msg/text/?a%20b%0Ac%26d%3D%C3%A9')
    expect(decodeURIComponent(url.split('?')[1]!)).toBe('a b\nc&d=é')
  })
})
