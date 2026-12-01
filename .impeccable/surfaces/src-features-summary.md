# สรุปเดือน (src/features/summary)

Brief approved by the owner on 2026-12-01 (P5). The behaviour is in docs/SPEC.md, screen 4.

- Job: see in ten seconds where this month's money went.
- Fifth item in the bottom nav, label สรุป. Month picker with two 44px arrows; no future months.
- One number leads: ส่วนที่เรากินจริง, large. Under it three quieter figures. Every figure has a name, an amount and a CSS bar measured against the biggest of the four. No chart library, no stat tiles, no cards.
- Bars: owl brown (what I ate), gold (cash out), debt rust (lent: it is owed to me), settled green (paid back). Colour never carries the meaning alone.
- แยกตามกลุ่ม is a plain ruled list, read-only, showing only the figures that are not zero.
- Empty month: the mascot and one line; this month also offers ไปหารบิล.
- Thai copy short and casual: "เดือนนี้ยังไม่มีรายการ".
