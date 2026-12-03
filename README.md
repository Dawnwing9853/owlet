# Owlet$

หารบิลและจดว่าใครติดใคร แอปภาษาไทยบนมือถือ ใช้คนเดียว ไม่มีบัญชี ไม่มีเซิร์ฟเวอร์ ข้อมูลอยู่ในเครื่องเท่านั้น
A Thai bill splitter and debt tracker for one person, as an installable web app. No accounts, no server: everything stays in the browser on your phone.

**เปิดแอป / Open:** <https://dawnwing9853.github.io/owlet/>

## ใช้ยังไง

- หารบิล: พิมพ์รายการจากใบเสร็จ เลือกว่าใครหารอะไร ใส่เซอร์วิส/VAT/ส่วนลด แล้วบันทึก
- ยอดค้าง: ดูว่าใครติดเรา เราติดใคร กด "จ่ายแล้ว" ได้ทันที แต่ละคนมี QR พร้อมเพย์ให้สแกนจ่าย
- กลุ่ม: รวมบิลของทริปหรือก๊วนเดียวกัน และลดจำนวนการโอน
- สรุป: ใช้ไปเท่าไหร่ ได้คืนเท่าไหร่ในแต่ละเดือน
- แชร์บิลเป็นข้อความ ส่งทาง LINE หรือเป็นรูปใบเสร็จ
- ตั้งค่า › ข้อมูล: สำรองเป็นไฟล์ และนำเข้าไฟล์สำรอง

**ติดตั้งลงมือถือ:** เปิดลิงก์ด้านบนใน Chrome (Android) แล้วเลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก" ใน Safari (iPhone) กดแชร์ › "เพิ่มไปยังหน้าจอโฮม" หลังเปิดครั้งแรกแล้ว ใช้แบบไม่มีเน็ตได้

**ข้อมูล:** เก็บใน `localStorage` ของเบราว์เซอร์นั้น ๆ เท่านั้น ลบข้อมูลเบราว์เซอร์ = ข้อมูลหาย ควรสำรองเป็นไฟล์เป็นระยะ ข้อมูลในเว็บนี้แยกจากข้อมูลที่เปิดผ่านเครื่องตัวเอง (`npm run preview`) ย้ายด้วยไฟล์สำรอง

## Development

Requires Node 22.

```bash
npm ci
npm run dev          # dev server (no service worker in dev)
npm test             # unit + property tests
npm run coverage     # src/domain and src/storage must stay at 100%
npm run typecheck
npm run lint
npm run build        # writes dist/, including the offline service worker sw.js
npm run preview -- --host   # try the build on a phone on the same Wi-Fi
```

Stack: React 19, Vite 8, TypeScript, Tailwind CSS 4, Vitest + fast-check, zod. Money is integer satang; balances are always derived from entries. The offline cache is a small hand-written service worker (`src/pwa/serviceWorker.ts`), written into the build by `vite-plugins/serviceWorker.ts`.

Deploy: every push to `main` runs the checks and publishes `dist/` to GitHub Pages (`.github/workflows/deploy.yml`). One-time setup: repo Settings › Pages › Source: **GitHub Actions**.

Docs: [docs/SPEC.md](docs/SPEC.md) (spec and decision log), [docs/HANDOFF.md](docs/HANDOFF.md), [DESIGN.md](DESIGN.md), reports in [docs/reports/](docs/reports/).

All names, phone numbers and IDs in tests, screenshots and docs are made up.
