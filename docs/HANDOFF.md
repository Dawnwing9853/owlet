# Owlet handoff (for Antigravity or any new AI agent)

Written 2026-12-03, at `main` = `24dfd41` (PR #9 merged). Updated 2026-12-03 for Phase 6 (see `docs/reports/phase-6.md`). Everything below is checked against the repo at that commit.

## สรุปสั้น ๆ (ภาษาไทย)

- **Owlet$** คือ PWA หารบิล + จดหนี้ ภาษาไทย ใช้คนเดียว (Panot) บนมือถือ เพื่อนไม่ได้ใช้แอป แค่ได้รับข้อความ/รูปแล้วโอนพร้อมเพย์
- ทำเสร็จแล้ว Phase 1–5 + รอบแก้จากการทดสอบบน Android + แท็บภาษาไทย/อังกฤษ + โลโก้ ทุกอย่าง merge เข้า `main` แล้ว (PR #1–#9)
- Phase 6 (ออฟไลน์, นกฮูกใน empty state, deploy ขึ้น Pages, README, audit) ทำแล้ว ดู `docs/reports/phase-6.md` รอ Panot ตรวจ
- รอ Panot เช็กบน Android จริง: แชร์รูป, ส่งทาง LINE, สแกน QR ในรูปที่แชร์ (และสแกน QR ด้วยแอปธนาคารจริง)
- กติกา: ตอบ Panot เป็นภาษาไทย, ห้าม force push, ถามก่อนติดตั้งแพ็กเกจหรือดาวน์โหลดอะไรใหม่, แก้ decision แล้วต้องแก้ `docs/SPEC.md` ใน commit เดียวกัน

The rest is in English so any agent can follow it.

---

## 1. Read these first (in this order)

1. `CLAUDE.md`: the short working rules.
2. `docs/SPEC.md`: the spec and the **Decision log** at its bottom. It is the source of truth; this handoff only summarises it. If they disagree, SPEC wins.
3. `PRODUCT.md` (product context) and `DESIGN.md` (the visual system as built). Screen briefs: `.impeccable/surfaces/*.md`.
4. `docs/reports/phase-5.md` (latest), then `language.md`, `android-round.md`, `phase-4.md`, `p3-p4-review.md`, `phase-3.md`, `phase-2.md`, `phase-1.md`. Reviews: `docs/reviews/`. Screenshots: `docs/screenshots/<report>/`.
5. `owlet-prompt.md`: the owner's original prompt. **Never delete or overwrite it.**

## 2. What the app is

- A mobile-first PWA for **one user** (the owner, a Thai university student) to split restaurant and trip bills with friends and track who owes whom. Think "Jabont CheckBill + Splitwise", Thai first.
- Friends never use the app. They get a text or a receipt image and pay the owner by **PromptPay** QR.
- Typical bill: 9+ people, mix of shared-by-everyone and some-people items, mostly typed at home from a receipt photo. Completeness and checking against the receipt matter more than speed.
- No backend, no accounts, no sync. All data lives in the browser's `localStorage`. Non-goals (do not build): login, backend, multi-user, multi-currency, OCR, notifications, percentage/share-based splits.
- Display name **Owlet$** (owl + wallet). Repo, file names and storage keys stay `owlet`.

## 3. Stack

| Thing | What |
|---|---|
| App | React 19 + Vite 8 + TypeScript 7 (strict), Tailwind CSS 4 (`@tailwindcss/vite`) |
| Tests | Vitest 5 + `fast-check` (property tests on money logic), `@vitest/coverage-v8`; Stryker for mutation testing (`npm run mutation`) |
| Validation | `zod` 4 for stored and imported data |
| QR | `qrcode` 1.5.4 draws the PromptPay QR on the device as SVG (no web service). `jsqr` 1.4.0 (dev only) decodes it in tests |
| Image share | `html-to-image` 1.11.13 turns the receipt into a PNG |
| Icons | `lucide-react` (no emoji icons) |
| Fonts | self-hosted `@fontsource/mitr` (all text) + `@fontsource/noto-sans-thai` (every digit and money amount; Mitr draws zero with a slash) |
| Lint | `oxlint` |
| i18n | own layer in `src/i18n`, no package |
| Offline | own service worker, no package: `src/pwa/serviceWorker.ts` → `sw.js` via `vite-plugins/serviceWorker.ts` (P6, owner's choice). Static `public/manifest.webmanifest` |
| Deploy | GitHub Pages via `.github/workflows/deploy.yml` (P6). The repo's Pages source must be set to "GitHub Actions" once. URL: https://dawnwing9853.github.io/owlet/ |

Node 22 works (used in the cloud sessions).

## 4. Run, build, test

```bash
npm ci                 # install exactly what package-lock.json says
npm run dev            # dev server
npm test               # vitest run  (630 tests passing at 24dfd41)
npm run coverage       # src/domain AND src/storage must stay at 100% (thresholds enforced in vite.config.ts)
npm run typecheck      # tsc -b
npm run lint           # oxlint
npm run build          # tsc -b && vite build
npm run mutation       # stryker (slow; optional)
```

Testing on the owner's Android phone: `npm run build` then `npm run preview -- --host` on the laptop, open the Network URL on the phone (same Wi-Fi).

Every phase must end with all of the above passing, and the results shown to the owner.

## 5. Code layout

```
src/domain/     pure TS, no React: money, split, ledger, repay, promptpay, summary,
                billStatus, reminder, shareText, backup, colors, date, types  (100% tested)
src/storage/    the only code that touches localStorage (repository.ts, key 'owlet:data'),
                zod schema, parse/quarantine, migrations, backup import/export
src/features/   balances, bill, groups, summary, settings  (screens + their logic)
src/ui/         shared components: Receipt, Sheet, BottomNav, MoneyInput, PersonChip,
                PromptPayQr, BackupBanner, QuarantineBanner, UndoBar, shareImage, format…
src/i18n/       th.ts (master: fixes the keys), en.ts (typed to the same shape), index.ts (useT(), msg())
public/icons/   app icon, maskable icon, favicon (owl head), apple-touch icon, mascot.svg
.claude/skills/impeccable/   the Impeccable design skill (Claude Code only)
```

Rules that must not break (details in SPEC):

- **Money is integer satang**, never floats. `.` is the only decimal mark, `,` only a thousands separator. Display always `฿1,234.00`.
- Every split uses **largest remainder**; ties go to the smaller `personId`. Friend ids start with `p-`, the owner is always `me`, loans `l-`, repayments `r-`.
- **Balances are never stored**, always derived from entries. A bill stores an `owed` snapshot at save time; it is never recalculated on load.
- Dates are `YYYY-MM-DD` strings, shown with the **Christian Era year** (`27 พ.ย. 2026`).
- Bad stored records are **quarantined**, never deleted; an unreadable or newer store is never overwritten.
- Design changes must never touch `src/domain` logic.

## 6. What is done (all merged into `main`)

| PR | Merged | What |
|---|---|---|
| (direct) | 2026-11-27 | Phase 1: setup + `src/domain` (money, split, ledger, promptpay, summary) with unit + property tests |
| (direct) | 2026-11-30 | Phase 2: storage, migrations, หารบิล screen (two steps รายการ / ใครหาร, pinned total bar), receipt preview, save/edit/delete, ประวัติ, person colours (30 slots), fonts |
| #1 | 2026-11-30 | Phase 2 report fixes, deferred items recorded in SPEC |
| #2 | 2026-12-01 | Dates shown with the Christian Era year everywhere (owner's Android test) |
| #3 | 2026-12-01 | Phase 3: ยอดค้าง (รายคน / รายบิล tabs), person detail, loans, partial repay, one-tap จ่ายแล้ว, copy reminder text, motion rules |
| #4 | 2026-12-01 | Phase 4: groups (list, detail, ลดจำนวนการโอน simplify per group, archive), group picker on bill and loan, แยกตามกลุ่ม on the person page |
| #5 | 2026-12-01 | P3/P4 review fixes: "หักกันแล้ว" for netted bills, debt rust on every open amount, Impeccable detect run (0 findings), DESIGN.md wording confirmed |
| #6 | 2026-12-01 | Android-test round: **PromptPay QR generated on the device** (top right of a person's page; under each friend who owes on a saved receipt), no "แสดง QR" button, own-QR-image upload removed, sheets close with a chevron or swipe down, quick item-name chips removed, ค่าอื่น ๆ folded into one button, ลบกลุ่ม (deletes the group only), **friends list moved to กลุ่ม › รายชื่อ tab** |
| #7 | 2026-12-01 | Thai/English switch in ตั้งค่า › ภาษา (per device, `localStorage` `owlet:lang`, not in backups). User-typed names are never translated; "เรา" shows as "Me" |
| #8 | 2026-12-01 | Branding: name Owlet$, icons, favicon, mascot, manifest |
| #9 | 2026-12-01 | Phase 5: สรุปเดือน (5th nav item "สรุป"), bill sharing (copy text, send via LINE link, share receipt PNG via Web Share API with download fallback), strict backup export/import in ตั้งค่า › ข้อมูล, backup reminder banner on ยอดค้าง. `html-to-image` installed with the owner's approval |

Current screens (bottom nav, left to right): **ยอดค้าง**, **หารบิล**, **กลุ่ม** (tabs กลุ่ม / รายชื่อ), **สรุป**, **ตั้งค่า** (tabs ประวัติ / พร้อมเพย์ / ข้อมูล / ภาษา).

## 7. Branding

- Name **Owlet$** (owner's pick, knowing `$` is the dollar sign while the app uses baht).
- Icon: a chubby squinting owl tucked in a tilted, creased **brick-red wallet** with a gold edge, a green banknote wad and gold ฿ coins; **gold ฿ eyes**; brown `#5E4129` background. Separate crop-safe maskable icon; favicon is the owl's head only.
- Files: `public/icons/` (`icon.svg`, `icon-maskable.svg`, `favicon.svg`, PNGs, `apple-touch-icon.png`, **`mascot.svg`** for empty states) and `public/manifest.webmanifest`. `mascot.svg` is already used on the empty สรุปเดือน month.
- Design drafts (not in the repo) are in the project's shared files: `owlet-brand/` (round pages and generator scripts).
- Palette, type and rules: `DESIGN.md` and the SPEC design brief. Light mode only, on purpose.

## 8. Pending: waiting on the owner (Panot)

1. **Android checks of Phase 5** on a real phone: sharing the receipt image through the share sheet, "ส่งทาง LINE" opening the LINE app, and scanning the QR inside the shared image.
2. **Scan the generated QR with a real Thai bank app** (only verified by decoding with `jsqr` against the EMVCo spec so far). The payee name shown in the bank app is the final check.
3. **English text review**: `src/i18n/en.ts`. A side-by-side table was given to the owner (`owlet/english-review.md` in the project's shared files). No confirmation recorded yet.
4. Earlier Android items never reported back: bottom nav hiding while typing, the largest font size, reload keeps data, anything slow or hard to tap.

## 9. Phase 6 (built 2026-12-03, waiting on the owner)

Report: `docs/reports/phase-6.md`. Offline service worker (own code, no package), mascot in every empty state, coin-gold underline under the bill total, GitHub Pages deploy workflow, README, final audit. SPEC's phase table ends at P6: anything after it needs the owner to say what comes next.

Deferred items with no phase yet are listed under "Notes for later phases" in SPEC (P2 critique leftovers, person-page button layout, re-running mutation tests). Ask the owner before picking any up.

## 10. Working conventions (follow these)

- **Talk to Panot in Thai.** Short, casual, no formal or translated-English Thai. Reports in `docs/reports/` are written in Thai too.
- **Work in phases.** After each: run all tests, show results, write `docs/reports/<name>.md` (+ screenshots in `docs/screenshots/<name>/`), commit, push, then **stop and wait for the owner's OK**.
- **When a decision changes, update `docs/SPEC.md` and its Decision log in the same commit** as the code. Keep CLAUDE.md pointing at the latest report.
- **Ask when something is ambiguous.** Do not add features outside SPEC.
- **Never force push.** Never rewrite pushed history.
- **Ask before downloading or installing anything new** (npm packages, browsers, CLIs). Dependencies are added in the phase that first uses them.
- Git identity for this repo only: `Dawnwing <198247418+Dawnwing9853@users.noreply.github.com>`:
  ```bash
  git config user.name "Dawnwing"
  git config user.email "198247418+Dawnwing9853@users.noreply.github.com"
  ```
- The repo is **public**: use made-up names, phone numbers and IDs only (in tests, screenshots, docs).
- Branches: CLAUDE.md says "push to origin main", but since PR #1 the practice has been a branch per piece of work and a PR the owner merges. Either is fine if the owner agrees; PRs are the default.
- UI work: the SPEC's "UI/UX workflow with skills" and "Anti-slop gate" sections describe Impeccable commands (`/impeccable shape`, `critique`, `audit`, `polish`) and `npx impeccable detect src/`. These are Claude Code skills; in another IDE, follow the same checks by hand (screenshots at 375px and 1280px, 44px touch targets, WCAG AA contrast, no emoji icons, Thai copy that sounds like a friend) and tell the owner which steps could not be run.
- `.mcp.json` configures a Playwright MCP server (Windows `cmd /c npx`), used for screenshots.

## 11. Useful files outside the repo

The Claude project's shared files (not on GitHub; ask the owner if you need them): `owlet/phase-5-brief.md` (the approved Phase 5 draft, also in `.impeccable/surfaces/`), `owlet/english-review.md` (Thai/English table), `owlet-brand/` (logo rounds and scripts).
