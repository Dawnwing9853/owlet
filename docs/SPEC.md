# Build "Owlet" — Thai bill-split + debt-tracker PWA (single user)

> Source of truth. `owlet-prompt.md` is the original prompt; changes since then are in the Decision log at the bottom.

App name: **Owlet$** (owl + wallet; was "Owlet" until 2026-12-01). Code, files and links stay `owlet`. Theme: a detective owl who never forgets who owes whom.

You are building a mobile-first PWA for ONE user (me) to split restaurant/trip bills with friends and track who owes whom. Think "Jabont CheckBill (https://jabont.com/checkbill/) + Splitwise", fully in Thai. Friends never use the app; they only receive text/image summaries and pay me via PromptPay.

Work in phases (below). **After each phase: run all tests, show me the results, commit, push to `origin main`, then STOP and wait for my OK.**

This folder already contains files (this spec, git). **Never delete or overwrite existing files.** When scaffolding Vite, choose "Ignore files and continue" (or scaffold in a temp folder and move the files in) — never "Remove existing files". Do not add features outside this spec. If something is ambiguous, ask instead of guessing. Start Phase 1 in plan mode.

---

## Setup before P1 (already done in this repo)
- Impeccable skill: installed in `.claude/skills/impeccable` (project-level, committed). Use it as `/impeccable <command>`.
- Playwright MCP: configured in `.mcp.json` (project scope). Approve it when Claude Code asks.
- unslop auditor plugin: I install it inside Claude Code with `/plugin marketplace add 0design/unslop-skill` then `/plugin install unslop@unslop`.
If `/impeccable` or Playwright is missing when you start, tell me — don't fake the UI review steps.
Do NOT also install Anthropic's `frontend-design` plugin: it overlaps with Impeccable and the two give conflicting instructions.

## Stack
- React + Vite + TypeScript (strict), Tailwind CSS
- Vitest for unit tests + `fast-check` for property-based tests on money logic
- `zod` for validating stored/imported data
- `html-to-image` to export the receipt as PNG. `qrcode` draws the PromptPay QR on the device (no web service); `jsqr` is a dev dependency that decodes it in tests
- `vite-plugin-pwa` for manifest + offline
- Fonts, self-hosted so they work offline: **Mitr** (rounded, loopless Thai) via `@fontsource/mitr`, plus **Noto Sans Thai** via `@fontsource/noto-sans-thai` for money amounts
- Deploy: GitHub Pages via GitHub Actions

## Folder layout
```
src/domain/     pure TS, no React: money, split, ledger, promptpay, summary  (100% unit-tested)
src/storage/    localStorage repository, zod schemas, migrations
src/features/   bill, balances, groups, summary, settings
src/ui/         shared components (Receipt, Chip, MoneyInput, BottomNav…)
```

## Money rules (non-negotiable)
- All money is **integer satang** (`type Satang = number`). Never floats. Convert only at input/display.
- Input: `.` is the only decimal mark; `,` is only a thousands separator (`1500` and `1,500` are ฿1,500.00; `0.50` is ฿0.50). Invalid input such as `1,5` shows an inline error. A money field is never silently blanked or read as 0.
- Display: always 2 decimals, `฿1,234.00` (en-US digits, Thai UI text). This applies everywhere amounts are shown.
- Every split uses **largest-remainder** distribution so parts always sum exactly to the whole. Ties go to the smaller `personId`.
- Balances are **never stored**; they are always derived from entries.

## Data model
```ts
Person   { id, name, isMe: boolean, archived?: boolean,
           needsName?: boolean /*recreated without a name*/, colorSlot?: number /*0-29, never a hex value*/ }
Group    { id, name, memberIds: string[], createdAt /*epoch ms*/, archived?: boolean, simplify?: boolean }
BillItem { id, name, price: Satang, sharedBy: string[], // personIds
           followsPeople?: boolean /*made by หารเท่าทั้งบิล: sharers follow the bill's people*/ }
Bill     { kind:'bill', id, title, date, groupId?: string,
           items: BillItem[], payers: Record<personId, Satang>,
           servicePct: number /*default 10, toggle*/, vat: boolean /*7%, default off*/,
           discount: Satang, note?: string,
           // snapshot computed at save time — ledger uses this (with payers), so history never changes if the algorithm changes:
           owed: Record<personId, Satang> }
Loan     { kind:'loan', id, date, lenderId, borrowerId, amount: Satang, groupId?, note? }
Repay    { kind:'repay', id, date, fromId, toId, amount: Satang, groupId?, note?,
           billId? /*set by จ่ายแล้ว on a bill: pays that bill first*/ }
Settings { myPromptPayId?: string, lastBackupAt?: number, schemaVersion: number }
```
Groups are optional: an entry with no `groupId` is "ไม่มีกลุ่ม".
Every `date` is a local calendar date string, `YYYY-MM-DD`.  Shown to the user with Thai month names and a Christian Era year (`27 พ.ย. 2026`). `servicePct` allows up to 2 decimal places; `0` means off.

## Bill calculation (src/domain/split.ts)
Order, per person:
1. Each item's price split equally among `sharedBy` (largest remainder) → subtotal.
2. Discount spread proportionally to subtotals.
3. Service charge % on (subtotal − discount), if enabled. Calculated once on the bill total, rounded half-up to the satang, then split in proportion to each person's (subtotal − discount).
4. VAT 7% on (subtotal − discount + service), if enabled. Calculated once on the bill total, rounded half-up to the satang, then split in proportion to each person's (subtotal − discount + service).
- The VAT switch is labelled "บวก VAT 7%" and is **off by default**. For printed prices that already include VAT, leave it off.
- There is no round-up to whole baht.
- Multiple payers: user enters how much each paid. Default = me paid everything. Block save if Σpayers ≠ bill total, showing the difference.
- Also block save: no items, discount larger than the items total, negative or non-integer amounts. 0-baht items are allowed.
- Limits: each amount, and the bill total, is at most ฿999,999,999.99. Service charge is 0–100%.
- Items with nobody in `sharedBy` → warning, block save.
- The bill total counts **every item with a valid price**, shared or not, so it can be checked against the receipt while typing. Per-person amounts cover shared items only; the rest is shown as "ยังไม่มีคนหาร".
- No separate "equal split" mode: one item shared by everyone covers it. Add a quick action "หารเท่าทั้งบิล" that creates one item with all participants. That item **follows the bill's people** (`followsPeople`): anyone added to or removed from the bill later is added to or removed from it too, also when the saved bill is edited. The first change to its sharers by hand (a chip, "ทุกคน", "ล้าง" or a bulk change) stops this for good. Changing its name or price does not.

## Ledger (src/domain/ledger.ts)
- Per entry, compute each person's net (paid − owed; for a bill, paid = `payers`). Within a bill, debtors owe creditors proportionally to what each creditor is still owed, one debtor at a time in `personId` order, so every debtor and creditor total matches exactly. Loans/repays are direct pairs.
- Aggregate into pairwise debts, net each pair. Optional "ลดจำนวนการโอน" (greedy debt simplification), applied **within a group only** and saved per group (`Group.simplify`). Entries with no group are never simplified.
- Overall balances (home) are the per-group debts, simplified where the group says so, summed and netted per pair. Group and overall views come from the same function.
- A repayment recorded from a person's detail page is filed automatically as one `Repay` per group (or no group), clearing the oldest debts first. Only groups where the debt runs the same way as the payment are touched; a group where it runs the other way is left as it is. Groups are taken in order of their earliest entry with that person. Paying more than the overall amount is allowed: the extra is filed with no group, so the debt turns around (e.g. owes ฿200, pays ฿250 → I owe them ฿50).
- Invariants to property-test: Σ net of all people = 0 for every entry and overall; deleting an entry fully reverts its effect; largest-remainder rounding never changes Σpayers − Σowed (= 0).

## PromptPay (src/domain/promptpay.ts)
- EMVCo payload: `000201`, `010212` (with amount), tag `29` { `0016A000000677010111`, `01` phone as `0066`+9 digits / `02` national ID 13 digits / `03` e-wallet 15 digits }, `5802TH`, `5303764`, `54` amount `x.xx`, then `6304` + CRC16-CCITT (poly 0x1021, init 0xFFFF, uppercase hex).
- Unit tests: CRC of "123456789" = `29B1`; payload structure for phone and 13-digit ID; reject invalid IDs.
- Valid IDs: phone is 10 digits starting with 0; national ID is 13 digits **with a correct Thai check digit**; e-wallet is 15 digits. Spaces and hyphens are ignored. Without an amount the payload uses `010211`.
- Solo app → QR is always MY PromptPay (set in ตั้งค่า), amount = what that friend owes me.
- Android-round decision: the QR is generated on the device from my PromptPay ID and the amount (`buildPromptPayPayload` → `qrcode`, error correction M, drawn as SVG, black on white with a 4-module quiet zone). No external API. There is no "แสดง QR" button and no QR image upload any more (an old stored `myQrImage` is dropped when loading). The QR sits where the money is asked for: top right of a person's page (amount = what they owe me in total) and under each friend who owes me on a saved bill's receipt (amount = their share of that bill alone). Unit tests decode the SVG with `jsqr`; a real bank-app scan is still checked by hand.

## Language (src/i18n)
- Thai is the default; English is chosen in ตั้งค่า › **ภาษา** (two buttons, each name written in its own language: ไทย, English). The choice is kept in this device's `localStorage` (`owlet:lang`), not in the backed-up data, and sets `<html lang>`. The screens change at once, without a reload, and a half-typed bill stays.
- `src/i18n/th.ts` holds every message and fixes the keys; `src/i18n/en.ts` is typed to the same shape, so a missing or extra key is a compile error. Messages with a name or number are functions (English handles "1 person / 2 people"). Components call `useT()`; code that is not a component (bill problems, reminder text, set-aside records, entry labels) calls `msg()`. No text is written into a screen any more.
- What does not translate: names, group names, bill titles and item names (they are what I typed). My own record is stored as "เรา" and shown as "Me" in English. The default item name from "หารเท่าทั้งบิล" is stored in the language it was made in. Amounts keep `฿` and the same digits; dates keep the Christian Era year with the month names of the language (`27 พ.ย. 2026` / `27 Nov 2026`).
- The reminder text for a friend ("คัดลอกข้อความทวง") follows the app language.
- Tests: both sets have the same keys; no English message contains a Thai letter; every message function returns text for sample values; the status-line separator " · " is kept in both languages.

## Screens (Thai UI by default, bottom nav)
1. **ยอดค้าง** (home): two big numbers "คนอื่นติดเรา ฿…" / "เราติดคนอื่น ฿…" (both in debt rust; the words say which way). List per person (all groups combined). Tap a person → detail: entries, breakdown by group, actions: บันทึกคืนเงิน (partial allowed), คัดลอกข้อความทวง. When they owe me and my PromptPay ID is set, the QR for that amount sits at the top right; without an ID there is a hint with a link to ตั้งค่า. Button "+ บันทึกยืมเงิน". The loan sheet has its own "ชื่อเพื่อนใหม่" field + เพิ่ม under the friend chips: the friend is saved at once and picked, so a loan never needs a bill or the รายชื่อ tab first. With no friends yet, the sheet says so and shows only that field. Saving with nobody picked says "เลือกเพื่อนก่อน หรือเพิ่มชื่อใหม่".
   - Two sub-tabs: **รายคน** (the list above) and **รายบิล**: each bill, newest first, with each friend who still owes for it and how much; bills with nothing open fold to the bottom under "เคลียร์แล้ว".
   - A friend whose part of a bill is cleared only because money going the other way cancelled it reads **หักกันแล้ว**, not จ่ายแล้ว (`BillPersonStatus.netted`); when a repayment contributed it reads จ่ายแล้ว.
   - A **จ่ายแล้ว** button records a full repayment in one tap: on each person row (filed like บันทึกคืนเงิน) and on each friend in a bill on รายบิล (linked to that bill with `billId`, in the bill's group). An "เลิกทำ" bar undoes it.
   - What is open per bill (`openEntries`): a repayment linked to a bill pays that bill first; everything else clears the oldest open amounts first. Simplification is not applied there.
   - The reminder text lists the open entries with what is still open on each.
2. **หารบิล**: title, optional group, participants (chips; add new friend inline), items (name, price, who shares — chips + "ทุกคน"), a folded **ค่าอื่น ๆ** button (closed by default, its label shows what is on, e.g. "ค่าอื่น ๆ · เซอร์วิส 10%"; opens by itself when something inside is wrong) holding Service charge %, VAT 7%, ส่วนลด ฿. There are no quick item-name chips. Payers section. Live **receipt preview** with per-person totals and per-item breakdown. Save → goes into ledger. Edit/delete from history.
   - Two steps on one screen, switchable at any time: **รายการ** (title, date, people, item lines, หารเท่าทั้งบิล, service, VAT, discount) and **ใครหาร** (who shares each item, payers, receipt).
   - A bar pinned at the bottom always shows the grand total, what still blocks saving, and save. Pressing save while blocked goes to the problem.
   - The date starts as today and can be changed.
   - "เรา" is in the people from the start. A new item has **nobody** sharing it (except หารเท่าทั้งบิล).
   - Several items can be ticked and given people at once ("ทุกคน" or "เลือกคน…"). This **replaces** who shared them.
   - Removing a person removes them from every item and from the payers, after asking if they were used.
   - "ทุกคน" stores the people at that moment. A person added later is not added to old items; the label becomes e.g. "10 จาก 11 คน". The one exception is an item made by หารเท่าทั้งบิล, marked "ตามคนในบิล" while it follows.
   - ใครมาบ้าง has "เลือกทุกคน" (shown from two friends up), which adds every friend who isn't in the bill. It then reads "มาครบทุกคนแล้ว".
   - Deleting a row that holds something, and giving several ticked items people at once, show an "เลิกทำ" bar above the total. It undoes that one change, and goes away on any later change or on save. There is no autosaved draft: reloading loses an unsaved bill.
   - A mistyped payment is named ("ยอดจ่ายของ ต้น พิมพ์ผิด"), and pressing save goes to that field. While editing, the button reads "บันทึกการแก้".
   - Payers start as "เราจ่ายหมด", which follows the total.
   - The receipt is at the end of ใครหาร on a phone, and a right column on wide screens.
   - No note field. A **กลุ่ม** picker (optional) sits above ใครมาบ้าง: choosing a group brings its members into the bill, leaving one takes nobody out. Archived groups are not offered.
3. **กลุ่ม** (4th item in the bottom nav, between หารบิล and ตั้งค่า):
   - Two sub-tabs at the top: **กลุ่ม** and **รายชื่อ** (friends as colour chips with แก้ชื่อ inline; the colour stays; people who still need a name come first, marked; "เรา" isn't listed; a duplicate name is warned about but allowed; friends are added on หารบิล only). A group's detail page has no tabs.
   - List: newest first, each with member chips and what the group owes me / I owe in it (or เคลียร์แล้ว). Archived groups fold under "เก็บแล้ว". "สร้างกลุ่ม" opens a sheet: name, friends to pick (a new friend can be added there). I am always a member. At least one friend is needed.
   - Detail (system back button closes it): members, แก้ชื่อ / สมาชิก, **ใครติดใคร** inside the group (the group's own debts, simplified when the switch is on), the **ลดจำนวนการโอน** switch with one line saying what it does, all entries filed in the group (read-only: loans and repayments are deleted from the person's page, bills from their receipt), เก็บกลุ่ม, ลบกลุ่ม.
   - **ลบกลุ่ม** deletes only the group: its bills, loans and repayments stay and become "ไม่มีกลุ่ม". It asks first, naming the group and the number of entries, and says that if ลดจำนวนการโอน was on, who owes whom reverts to the plain amounts (each person's total stays the same). It cannot be undone.
   - A member who has entries in the group cannot be taken out. A group can be archived only when nobody owes anybody in it; it can be brought back any time. Archived groups stay readable.
   - บันทึกยืมเงิน has an optional group picker, listing only groups the chosen friend is in.
   - The person's page has **แยกตามกลุ่ม** (only when some of the debt sits in a group): one row per group, adding up to the total.
4. **สรุปเดือน** (5th item in the bottom nav, label **สรุป**, between กลุ่ม and ตั้งค่า):
   - A month picker `‹ ธันวาคม 2026 ›` (Christian Era year; starts at this month; the next arrow is off at this month, so no future months). Under it the four figures, each with a name, an amount and a CSS bar measured against the biggest of the four: **ส่วนที่เรากินจริง** (my `owed`; the biggest number on the page), **เงินที่ควักออกไป** (my `payers` amounts in bills + money lent), **ให้ยืม**, **ได้คืน**. Bar colours: owl brown, gold, debt rust (it is owed to me), settled green; the name and the amount always say what each is.
   - **แยกตามกลุ่ม**: one row per group with a figure (ไม่มีกลุ่ม last): its name, and only the figures that are not zero, e.g. "กินจริง ฿300.00 · ควัก ฿900.00". Rows are read-only.
   - A month with nothing in it shows the mascot and one line; this month also offers "ไปหารบิล".
5. **ตั้งค่า**: my PromptPay ID (optional; it makes the QR and goes in the reminder text), backup, history list. Friends moved to กลุ่ม › รายชื่อ (archiving friends comes later).
   - Four sub-tabs: **ประวัติ** (shown first), **พร้อมเพย์** (the ID, and a preview of the QR friends will scan), **ข้อมูล** (backup, see Storage & backup) and **ภาษา** (Thai / English). The bottom nav has five items; switching keeps a half-typed bill. On touch screens the nav hides while typing in a field.
   - ประวัติ: saved bills, newest date first, with title, date, head count and total. A row opens the receipt **as saved** (from the `owed` snapshot), with แก้ and ลบ above it. Delete asks first, naming the bill and total.
   - แก้ opens the bill on หารบิล with "กำลังแก้ …" and เลิกแก้. A half-typed new bill is set aside and comes back after saving or cancelling (kept only while the app is open); both return to ประวัติ. Unsaved changes to an edit are only dropped after asking. Deleting the bill being edited ends the edit.
   - Every bottom sheet has a chevron-down button at the top right and a grip bar; dragging the header down (past 80px, or a quick flick) closes it, so "ยกเลิก" never needs a scroll. Esc still works.

## Sharing
Under an opened saved bill in ตั้งค่า › ประวัติ, below the receipt, three buttons:
- **คัดลอกข้อความ**: copies the text. The text is: title · date, ยอดสุทธิ (the total), one line `name amount` for everyone with a share above zero (me included, whoever paid), and "โอนพร้อมเพย์ <id> ได้เลย" when my PromptPay is set. It is in the app's language when it is made.
- **ส่งทาง LINE**: a link to `https://line.me/R/msg/text/?<the same text, URL-encoded>` (checked 2026-12-01: still LINE's text link; on a desktop browser LINE redirects it to its share page).
- **แชร์รูป**: the same receipt as on screen (thermal look, with the QR under each friend who owes me), drawn out of sight at 380px wide and turned into a PNG at twice the size with `html-to-image`, after the fonts are loaded. On a phone it goes to the share sheet as a file (Web Share API); if the browser can't share files, or refuses, the PNG is saved instead and a line says so. Closing the share sheet is not an error. The file is named `owlet-<Latin letters and digits of the title, or "bill">-<date>.png`: some browsers drop the whole name when it has Thai in it.

## Storage & backup
- localStorage through one repository module; zod-validate on load; `schemaVersion` + migration functions.
- Ask `navigator.storage.persist()` on every start until the browser says yes (it may say yes later, once the app has been used). ข้อมูล shows a warning line only while the answer is no.
- Load and import use the same checks: every bill has Σ`payers` = Σ`owed`, every date is a real `YYYY-MM-DD` date, every amount is within limits. `owed` is never recalculated on load.
- A record that fails is quarantined with a Thai message, the rest still loads, and its raw data is kept through later saves. If the whole store can't be read, or comes from a newer app version, nothing is overwritten and a recovery screen is shown.
- A bill can only be saved through the repository, which computes `owed` with `finalizeBill`.
- An error boundary shows a recovery screen (export raw data, reset after confirming) instead of a blank page.
- My own person record always has the id `me`.
- Every person id in a bill (`items[].sharedBy`, `payers`, `owed`), loan, repayment and group `memberIds` must exist in `people`. If one is missing on load, recreate that person under the same id; never quarantine the money entry. Reuse the name from a quarantined record of that person if it has a usable one, otherwise use "(ไม่ทราบชื่อ)" with `needsName`, so it can be renamed in ตั้งค่า. A bill can only be saved with people who exist.
- An unknown `groupId` counts as "ไม่มีกลุ่ม"; the stored value is kept.
- While anything is quarantined, a permanent banner appears wherever money is shown: "มี X รายการที่อ่านไม่ได้ ยอดอาจไม่ครบ", with the details and a raw-data export. There is no way to delete quarantined records yet.
- `colorSlot` and `needsName` are hints: an invalid value is dropped and never quarantines a person.
- Export JSON `{ schemaVersion, exportedAt (ISO date and time), data: { people, groups, entries, settings } }`, saved as `owlet-backup-YYYY-MM-DD.json`. Making a backup sets `settings.lastBackupAt` first, so the file carries it and a file imported later brings the same value back. The file is made even if the device is too full to save that time (a line says so). Quarantined records are not in it; they stay in the raw-data export.
- Import (ตั้งค่า › ข้อมูล › นำเข้าไฟล์): the file goes through the same checks as loading, plus: it must be JSON of at most 20 MB, the top-level `schemaVersion` must equal the one in `data.settings`, a newer version is refused, an older one is migrated. **Any record that fails refuses the whole file** (a replace with a file missing records would lose money); the sheet says why and lists up to 5 records, and nothing on the device changes. A good file opens a sheet: export date, counts in the file against counts on the device (บิล, ยืม/คืน, เพื่อน, กลุ่ม), "แทนที่แล้วข้อมูลในเครื่องนี้หายทั้งหมด กู้คืนไม่ได้", a warning if records here are set aside (they go too, with a raw export button), "ส่งออกของตอนนี้ก่อน", and **แทนที่ข้อมูล** / **ยกเลิก** (cancel has focus). After replacing, the app starts over on the file's data (nothing half-typed or open can point at what was replaced) and lands on ข้อมูล with a confirmation. The language is not in the file.
- Backup reminder, at the top of ยอดค้าง: when the last backup is more than 7 days old ("ยังไม่ได้สำรองมา X วัน", X in whole days), or there never was one and there is at least one entry ("ยังไม่เคยสำรองข้อมูล"). Entries have no save time, so the never case has no day count. **สำรองเลย** saves the file right there and the reminder turns into a confirmation line until closed; **เตือนพรุ่งนี้** hides it for 24 hours (kept per device in `localStorage` `owlet:backup-nag-hidden`, not in the backup). The clock is read again whenever the app comes back to the front.
- Load and import check that a bill total is at most ฿999,999,999.99 and that `servicePct` has at most 2 decimals (problem code `amount`), like saving does.

## Design brief: "detective owl, minimal receipt" (input for Impeccable, not a substitute for it)
Feed this into `/impeccable init` and `/impeccable shape`. Impeccable may refine details, but these are fixed constraints:
- Register: **product** (app UI / tool), not brand/marketing.
- Users: me, a Thai university student, on my phone. I mostly enter bills at home later, from the receipt or a photo of it; sometimes at the restaurant table, one-handed and in a hurry, which must still work. A typical bill has 9 or more people, splitting a mix of shared-by-everyone items and items only some people had. Priority: easy to enter completely and check against the receipt, then speed. Both matter more than visual flair.
- **Light mode only** (intentional — tell Impeccable so it doesn't flag missing dark mode). Set `color-scheme: light`.
- Palette (owl feathers + gold coins). All text pairs below pass WCAG AA on the background:
  | Token | Hex | Use |
  |---|---|---|
  | bg (parchment) | `#FBF7F1` | page background — near-white, NOT yellow cream |
  | ink (espresso) | `#2B1D14` | body text (15.3:1) |
  | primary (owl brown) | `#6B4A2F` | primary buttons, white text on it (7.9:1) |
  | line (feather tan) | `#B8916A` | dividers and container outlines ONLY — never text (2.7:1) |
  | edge (darker tan) | `#AA845E` | borders of fields and buttons: 3:1 or better on bg and white |
  | gold (coin) | `#D4A017` | coins, highlights, icon accents — shapes ONLY, never text on light bg (2.2:1); espresso text on gold is fine (6.9:1) |
  | gold-text | `#8A6508` | when text must look gold (5.0:1) |
  | debt (rust) | `#B23A1E` | money owed (5.6:1) |
  | paid (olive) | `#4F6B2E` | settled / cleared (5.7:1) |
- Owl lives in the details (mascot, empty states, coin-gold numbers), not in brown everywhere. Avoid the coffee-shop / luxury brown-gold-cream look. **Deferred to P6**, with the PWA icons: there is no artwork yet, and none is to be invented before then.
- Big tabular numerals for amounts. The receipt preview looks like a thermal receipt: dashed separators, zigzag bottom edge.
- Typography: **Mitr** for all text; **Noto Sans Thai** for money amounts **and for every digit** (Mitr draws zero with a slash). Check line-height for Thai vowels/tone marks (no clipped marks); test real Thai strings, not lorem ipsum.
  - Mitr has look-alike glyphs (ก ถ ภ, บ ป, ข ช). Test short friend names with these letters at 14px; if they're hard to tell apart, tell me and propose LINE Seed Sans TH (OFL, self-host) instead.
  - Check whether Mitr supports tabular figures (`font-variant-numeric: tabular-nums`). If not, use a rounded Latin font that does, for money amounts only, and tell me which one.
  - Result (P2): Mitr has no tabular figures. Noto Sans Thai digits all have the same width by default, so money columns line up with it. It is not a rounded face.
- Mobile-first, 44px touch targets, 16px inputs (no iOS zoom), `inputmode="decimal"` for money, visible focus, safe-area insets, WCAG AA contrast.
- No emoji icons in UI; use a small icon set (lucide-react).
- **Person colours** (up to 30 friends), so big groups are easy to tell apart. 30 slots: 0-14 soft chips, 15-29 solid chips with white text. Slots 18-29 use the hues of 3-14; slots 15-17 are navy, deep violet and dark teal. The values are CSS variables `--person-N-bg` / `--person-N-fg` in `src/index.css`, each pair tested at 6:1 or better.
  - A new friend gets the slot used least among non-archived friends; ties prefer soft slots, then random. Colours are never picked while drawing. A missing or invalid slot falls back to `hash(id) % 30`.
  - Chips have a thin border of the same hue, in the item "who shares" picker, the payers section and person lists. The name is always shown: past about 15 colours some look alike, so the name identifies the person.
  - Me is not a slot: an owl-brown chip labelled "เรา".
  - Never use person colours for amounts or status, or debt rust or paid olive for people. Slots 18, 29 and 14 sit closest to paid and rust: re-check them at 375px when debt and paid states reach real screens.
  - The shared receipt stays black and white (thermal look) for now.
- **Person names are at least 16px everywhere.**

## Motion (P3)
Motion says what happened and where it came from; it never makes the owner wait.
- Three lengths: press 100 ms, arrive 220 ms, leave 150 ms (`--dur-press`, `--dur-in`, `--dur-out`); two curves, `--ease-out` for arriving and `--ease-in` for leaving. No spring or bounce, no counting-up numbers, no swipe gestures (there is always a button).
- A press scales to 0.97 and back. Sheets rise from the bottom over a fading backdrop. A person's page slides in from the right and out to the right (the leave is timer-driven, never waits for an animation event). A changed amount fades to its new value. A person who has just cleared stays in the list with "เคลียร์แล้ว" until the owner leaves ยอดค้าง. The "เลิกทำ" bar rises above the nav and leaves after 8 seconds.
- Only `transform` and `opacity` move. Nothing blocks a tap, and a second tap during a motion is handled at once.
- `prefers-reduced-motion: reduce` turns all travel and fades off; presses answer with a dimmer colour instead.
- Not animated yet: sheets and the undo bar leaving (they disappear at once).
- One playful exception (owner's request, 2026-12-03): tapping the mascot throws 12 coins and notes out of the wallet, up and outwards, then falling (800 ms, longer than the three lengths because a throw needs time to land). Pieces never take taps, at most 3 bursts are on screen, timers clear them. The mascot is decoration: hidden from screen readers and not in the tab order. With reduced motion there is no throw, only the press.

## UI/UX workflow with skills
Impeccable's command set changes between versions: run `/impeccable` alone first to see the list, and if a command below is missing, use the closest one and tell me.
| When | Do |
|---|---|
| Start of P2 (once) | `/impeccable init` → writes PRODUCT.md (+ DESIGN.md) from the brief above. Ask me its questions; don't invent answers. |
| Before building each new screen | `/impeccable shape <screen>` → show me the brief, wait for my OK, then build |
| After each screen works | Open it with Playwright at 375px and 1280px, screenshot. Then `/impeccable critique <screen>` and `/impeccable audit <screen>`; fix everything rated high/critical |
| P3 and P5 | `/impeccable harden` on flows with input: empty states, invalid amounts, long Thai names, 0-baht items, huge bills |
| After every UI change | `npx impeccable detect src/` and `npx impeccable detect <dev-server URL>` (deterministic anti-pattern detector). Zero findings, or a written reason for each ignore in `.impeccable/config.json`. If Impeccable's design hooks are available (impeccable.style/docs/hooks), enable them so the detector runs while you edit |
| End of each UI phase | **Anti-slop gate** (below), then `/impeccable polish` → screenshots before/after in the phase report |
Design changes must never touch `src/domain` logic; if a polish pass breaks a test, revert it.

## Anti-slop gate (must pass before a UI phase is "done")
Goal: the app must look like a designer made it for this exact use, not like a generic AI app.
1. **Independent audit.** Spawn a fresh subagent that has NOT seen the design work. It runs `/unslop:audit` and reviews the Playwright screenshots against impeccable.style/slop. It only reports; it does not edit.
2. **Fix with targeted commands, not a redesign:** `/impeccable quieter` (too much decoration), `/impeccable distill` (too many elements), `/impeccable typeset` (generic type), `/impeccable colorize` (generic palette), `/impeccable layout` (template-looking composition). Only use `bolder` if I say the design is too timid.
3. **Re-run** `npx impeccable detect` + the subagent audit until no high/critical findings remain.
4. **Show me** screenshots of every screen (375px) and the findings list. I make the final call.

Known tells to reject on sight: purple/blue gradients, gradient text, glassmorphism, glow shadows, cards nested in cards, every element `rounded-2xl` + shadow, a hero/welcome banner inside an app, emoji used as icons, sparkle ✨ "AI" decorations, stat tiles with made-up numbers, Inter/Roboto as the only font, centered everything, identical card grids, a round cute owl that looks like Duolingo or Hootsuite, shiny gold-coin clip-art, brown-gold "luxury" gradients.

**Thai copy is part of the gate.** UI text must sound like a Thai friend, short and casual ("ใครจ่าย?", "ต้นติดเรา ฿240"), never translated-English or formal ("ยินดีต้อนรับสู่แอปพลิเคชันจัดการค่าใช้จ่าย", "ดำเนินการสำเร็จ"). No slogans, no marketing lines, no exclamation spam. Empty states say what to do next in one line.

## Phases
| Phase | Scope | Done when |
|---|---|---|
| P1 | Project setup + `src/domain` (money, split, ledger, promptpay, summary) | All unit + property tests pass; no UI yet |
| P2 | Storage, migrations, หารบิล screen + receipt preview, save/edit/delete bill | Can create a multi-payer bill with VAT/service/discount and reload safely |
| P3 | ยอดค้าง, person detail, loans, partial repay, QR, copy reminder | Balances match domain tests; QR scans in a Thai bank app (I'll check manually) |
| P4 | Groups + per-group balances + simplify | Group and overall views agree |
| P5 | สรุปเดือน, text + image share, export/import + backup banner | Import of an exported file round-trips identically |
| P6 | PWA (manifest, icons, offline), the owl details from the design brief (mascot, empty states, coin-gold numbers), GitHub Actions deploy to Pages, README; final `/impeccable audit` of the whole app | Installable on phone, works offline, no high/critical audit issues left |

Phase report format: what was built · test results · screenshots (UI phases) · Impeccable findings fixed / deferred · anything you were unsure about.
Save each report as `docs/reports/phase-N.md` with screenshots in `docs/screenshots/phase-N/`, and commit them.

## Source of truth
- Save this spec as `docs/SPEC.md` in the repo on the first step. Add a short `CLAUDE.md` that points to `docs/SPEC.md`, `PRODUCT.md`, `DESIGN.md` and the latest report, so a new session picks up where the last one stopped.
- When I change a decision (here or in another chat), update `docs/SPEC.md` in the same commit as the code. Keep a `## Decision log` at the bottom of it: date · decision · reason.

## Notes for later phases
- P4 decided (owner): a repayment in a simplified group is filed in that group, so the group and overall views always agree. The group's simplification may then route what is left differently, so a pair can keep a remainder; the totals per person are still right. The note below is how it was found:
- P4: in a group with "ลดจำนวนการโอน", a repayment changes the nets and the greedy simplification can then route the group's debts differently, so the pair may not end at zero. The property tests for `planRepayment` leave simplified groups out until P4 decides how repaying works there.
- P5 done: renaming a friend stored first has a test; load and import check the bill total and `servicePct` decimals.
- Deferred from P2, no phase set yet (from `/impeccable critique` and `/impeccable audit`; the full critique is only on the owner's laptop in `.impeccable/critique/`):
  - Step รายการ does not show the items total and the service charge.
  - Hard to see who isn't sharing anything.
  - Unselected solid person chips look as strong as selected ones (the ring and tick help).
  - No shortcuts on the payers side. Outside this spec: ask the owner before building.
  - Small: adding a duplicate name on หารบิล is not warned about; nothing says a half-typed bill was set aside; ใครหาร has no "next" button; "หารเท่าทั้งบิล" reads oddly as an item name.
  - The pinned bar on หารบิล covers 19–26% of the screen normally, 43–60% in landscape (740x360) and 50–78% at 200% text. Content can still be scrolled to.
- DESIGN.md: its descriptive wording (e.g. "The receipt you can check") was written by the agent; the owner confirmed it as it is on 2026-12-01.

## Non-goals (don't build)
Accounts/login, backend, multi-user sync, multiple currencies, receipt OCR, notifications, percentage/share-based splits.

## Decision log
| Date | Decision | Reason |
|---|---|---|
| 2026-11-27 | Removed round-up (`roundUp` field, toggle and surplus logic). | Owner: "don't round up". |
| 2026-11-27 | Removed `Bill.paid`; the ledger uses `payers` + `owed`. | Without round-up, `paid` always equals `payers`. |
| 2026-11-27 | Money always shows 2 decimals, everywhere. | Owner choice. |
| 2026-11-27 | Simplify is saved per group (`Group.simplify`), and home uses the same simplified debts. | Otherwise home and group views disagree after repaying along a simplified route. |
| 2026-11-27 | Repayments from a person's page are filed per group, oldest debt first (build in P3). | Keeps group screens consistent with the home total. |
| 2026-11-27 | PromptPay national IDs must pass the Thai check digit. | Catches most mistyped IDs before they become a QR code. It is not complete: about 9% of single-digit typos pass, including every typo in the 3rd digit. |
| 2026-11-27 | Service and VAT are rounded half-up once on the bill total, then split by largest remainder. | The bill total matches one calculated as a whole. |
| 2026-11-27 | Largest-remainder ties go to the smaller `personId`. | Results don't depend on object key order. |
| 2026-11-27 | Dates are `YYYY-MM-DD` strings; `createdAt` is epoch ms. | No timezone bugs in the month filter. |
| 2026-11-27 | Dependencies are installed in the phase that first uses them. | No unused packages. |
| 2026-11-27 | Amounts and bill totals are capped at ฿999,999,999.99; service charge is 0–100%. Added in P1, for the owner to confirm. | Keeps sums exact. A property test found that valid prices could add up to a total no payer amount could match. |
| 2026-11-27 | VAT keeps one switch, "บวก VAT 7%", off by default. | Owner choice. VAT-inclusive prices work with it off. |
| 2026-11-27 | `,` is not accepted as a decimal mark. | Owner: types `1500` or `0.50`. Revisit if an Android keyboard offers only `,`. |
| 2026-11-27 | Limits confirmed: ฿999,999,999.99 per amount and bill; service 0–100%. | Owner choice. |
| 2026-11-27 | Settings asks the owner to check the payee name after entering a PromptPay ID (P3). | Owner approved; the check digit misses about 9% of single-digit typos. |
| 2026-11-27 | Corrupted records are quarantined and kept; an unreadable or newer store is never overwritten. | Phase 1 review: one bad record must not break the app or lose data. |
| 2026-11-27 | My person record has the fixed id `me`. | If that record is ever damaged, recreating it keeps all entries linked. |
| 2026-11-27 | P2 downloads approved: unslop's npm dependency, `npx impeccable`, and the Impeccable engine from GitHub Releases (SHA-256 checked). | Owner choice. |
| 2026-11-27 | Bills are mostly entered at home later; 9+ people and mixed splits are typical. Completeness and checking against the receipt come before speed. One-handed table use stays supported. | Owner's answers to `/impeccable init`; they differed from the original brief. |
| 2026-11-27 | Fonts are Mitr + Noto Sans Thai: Mitr for all text, Noto Sans Thai for money amounts. | Owner chose "Mitr + Noto Sans Thai" instead of the proposed Rubik. The owner confirmed which font does what. |
| 2026-11-27 | Friend ids start with `p-`, which sorts after `me`, so when a split ties the leftover satang goes to me. | Agent choice in P2: with the smaller-id tie rule, other id formats would always charge a friend. |
| 2026-11-27 | Owner reaffirmed: at the end of every phase, run all tests, commit, push to `origin main`, then stop for the owner's OK. | Phase 2 review. |
| 2026-11-27 | Mid-phase backups go to the `p2-wip` branch, made without switching branches. Only commits with passing tests, scanned for personal data first. | Owner approved; unfinished work existed on one laptop only. |
| 2026-11-27 | Commits use the GitHub noreply address, set for this repository only. Earlier commits are left as they are. | Owner choice. |
| 2026-11-27 | Missing people are recreated on load; an unknown `groupId` counts as no group; a bill can only be saved with people who exist. | Phase 2 review: dangling ids loaded silently and showed up in balances. |
| 2026-11-27 | A permanent banner shows while anything is quarantined, with no delete button. | Phase 2 review, owner choice: a quarantined bill drops out of balances. |
| 2026-11-27 | Friend rename is built in P2. | Owner choice: recreated people need a name. |
| 2026-11-27 | Each friend has a stored colour slot (30 slots); names are at least 16px. | Owner request: tell people apart in big groups. |
| 2026-11-27 | Both fonts are self-hosted with only the Thai and Latin subsets. | Phase 2 review: the app must work offline. |
| 2026-11-27 | Bill screen is two steps (รายการ / ใครหาร) with a pinned total bar; people see all items first, then say who shares. | Owner: types every item first; checks the grand total against the receipt. |
| 2026-11-27 | A new item starts with nobody sharing it. | Owner choice: nobody is charged without being picked. |
| 2026-11-27 | Several items can be assigned at once. Added to the original spec. | Owner chose this structure in `/impeccable shape`. |
| 2026-11-27 | The bill total includes items nobody shares yet. | Otherwise the total would read ฿0.00 while items are being typed. |
| 2026-11-27 | Shape brief approved: me included from the start, batch assign replaces, removing a person asks first, "ทุกคน" does not grow later, receipt placement, no note field. | Owner approved the brief. |
| 2026-11-27 | Solid person colours 15-17 changed to navy `#1F3A68`, deep violet `#3B2F6B` and dark teal `#0B4F4A`. | Owner choice from screenshots: the amber, ochre and mustard versions looked like the owl-brown "เรา" chip. |
| 2026-11-27 | `/impeccable critique` runs once, covering the bill and settings screens together, with its two subagents. | Owner choice, to save usage. The spec asks for one after each screen. |
| 2026-11-27 | Editing a saved bill sets any half-typed new bill aside, and brings it back afterwards (kept only while the app is open). | Owner choice in `/impeccable shape` for ตั้งค่า. |
| 2026-11-27 | ตั้งค่า has two sub-tabs, ประวัติ (shown first) and เพื่อน. | Owner choice: history grows and the friend list can be 30 long. |
| 2026-11-27 | Settings brief approved: sub-tabs, history shows bills as saved, ask before dropping unsaved edits, nav hides while typing on touch screens, duplicate names warned but allowed. | Owner approved the brief. |
| 2026-11-30 | The item made by หารเท่าทั้งบิล follows people added to or removed from the bill until its sharers are changed by hand. Stored as `BillItem.followsPeople`. An exception to "ทุกคน does not grow". | Owner choice after `/impeccable critique`: a friend added later silently owed nothing. |
| 2026-11-30 | "เลือกทุกคน" added to ใครมาบ้าง. Not added: "the rest" on ใครหาร, and "same people as the last bill". | Owner choice: a bill of 13 took 12 taps. |
| 2026-11-30 | One-step "เลิกทำ" after deleting a row or changing several items at once. No autosaved draft. | Owner choice. |
| 2026-11-30 | Field and button borders use a darker `edge` colour, `#AA845E`. `line` stays for dividers and container outlines. | Owner choice: `#B8916A` is 2.70:1 on the page, under 3:1 for non-text contrast. |
| 2026-11-30 | Digits use Noto Sans Thai everywhere, through a digits-only face (U+0030–0039) listed before Mitr. All other text stays Mitr. | Owner choice at the anti-slop gate: Mitr draws zero with a slash, so "10 คน" read like terminal text. |
| 2026-11-30 | The owl details (mascot, empty states, coin-gold numbers) move to P6, with the PWA icons. | Owner choice at the anti-slop gate: no artwork exists yet. |
| 2026-11-30 | Anti-slop gate passed for the bill and settings screens: no high or critical finding after the re-audit. | Owner approved from 375px screenshots. |
| 2026-12-01 | Loans get `l-` ids and repayments `r-` ids. Settings are checked field by field: a bad field is set aside on its own (new problem code `promptpay`, "เลขพร้อมเพย์ผิด"), the rest still loads. | P3 notes from the Phase 2 review. |
| 2026-12-01 | A repayment can be more than is owed; the extra turns the debt around and is filed with no group. | Owner choice at the start of P3. |
| 2026-12-01 | A repayment from a person's page only clears groups where they owe in that direction, oldest first; other groups are untouched. | Owner choice at the start of P3: ได้คืน in สรุปเดือน stays equal to money really received. |
| 2026-12-01 | ยอดค้าง gets sub-tabs รายคน / รายบิล and one-tap "จ่ายแล้ว" buttons. จ่ายแล้ว on a bill is stored as a Repay with `billId`, so that bill shows as paid; other repayments clear the oldest open amounts first. | Owner request on the P3 brief, and owner choice (link to the bill). |
| 2026-12-01 | No generated PromptPay QR and no `qrcode` package: I add my own bank QR image, shown with the amount under it. The payee-name check is dropped. **Superseded 2026-12-01** (generated QR, see below). | Owner choice on the P3 brief. |
| 2026-12-01 | Motion rules added (see Motion): three lengths, two curves, only transform and opacity, reduced motion turns movement off. | Owner asked for motion and interaction design in P3 and approved the draft. |
| 2026-12-01 | Dates are shown with the Christian Era year (ค.ศ.) everywhere, e.g. `27 พ.ย. 2026`. | Owner's Android test: the date field showed ค.ศ. but the receipt showed พ.ศ. Owner chose ค.ศ. for the whole app. |
| 2026-12-01 | A repayment in a group with ลดจำนวนการโอน is filed in that group (as for any group). The pair may keep a remainder after the group re-simplifies; per-person totals stay right. | Owner choice at the start of P4: group and overall views must always agree. |
| 2026-12-01 | Groups get a 4th bottom-nav item, a bill and loan group picker, and แยกตามกลุ่ม on the person's page. Archiving needs a settled group, and a member with entries in the group cannot be removed. | Owner approved the P4 brief. Keeps every entry's people inside its group's member list. |
| 2026-12-01 | A bill cleared only by money going the other way reads "หักกันแล้ว", not "จ่ายแล้ว". | Owner agreed at the P3 review: nobody transferred anything, so "paid" misled. |
| 2026-12-01 | Every open amount (ติดเรา and เราติด) uses debt rust; the words say the direction. | Owner choice at the P3 review. |
| 2026-12-01 | `npx impeccable@4.11.1 detect` on `src/` and on the built app: 0 findings except `cream-palette` on the page background (already pinned by the owner); `#000` in the receipt's torn-edge mask added to the ignore list with a reason. | Owner approved running the Impeccable checks on P3 and P4. |
| 2026-12-01 | The wording in DESIGN.md (Creative North Star "The receipt you can check", the Overview and the named rules) stays as written. | Owner confirmed it as it is. |
| 2026-12-01 | The PromptPay QR is generated on the device with the `qrcode` package (and `jsqr` for tests), replacing the P3 "own QR image" decision. The image upload, `myQrImage` and the "แสดง QR" button are removed. | Owner's Android test: wanted the QR generated from the number and shown at the corner of bills and payment screens. Owner approved installing both packages. |
| 2026-12-01 | Saved-bill receipts show a QR under each friend who owes me for that bill, for that bill's amount only. A person's page shows one for the total they owe. | My reading of "QR in the corner of bills and payment screens"; not contradicted. |
| 2026-12-01 | Bottom sheets get a chevron-down button and swipe-down-to-close. | Owner's Android test: had to scroll down to reach ยกเลิก on บันทึกยืมเงิน. |
| 2026-12-01 | The quick item-name chips are removed. ค่าอื่น ๆ (service, VAT, discount) folds into one button, closed by default; it still works as before and opens by itself on an error. | Owner's Android test: the chips were cluttered. Owner chose "fold into a button" for ค่าอื่น ๆ. |
| 2026-12-01 | กลุ่ม gets ลบกลุ่ม: deletes only the group, entries become ไม่มีกลุ่ม, asks first. | Owner choice ("ลบแค่กลุ่ม"). |
| 2026-12-01 | The friends list moves from ตั้งค่า to กลุ่ม as the **รายชื่อ** sub-tab. ตั้งค่า sub-tabs are now ประวัติ and พร้อมเพย์. | Owner request. The bottom nav label stays กลุ่ม. |
| 2026-12-01 | Thai/English language switch is a separate PR from the Android-round fixes; the logo, mascot and name are handled in their own thread. | Needs every screen translated, and the English is for the owner to review. |
| 2026-12-01 | Language switch built (ตั้งค่า › ภาษา): own i18n layer in `src/i18n` with no package, typed so both languages have the same keys, Thai by default, choice kept per device and not in the backup. English is for the owner to review. | Owner's Android test item 8. No i18n package was needed, so nothing was installed. |
| 2026-12-01 | User-typed names are never translated. "เรา" is shown as "Me" in English. The reminder text for a friend follows the app language. | Keeps data as typed; my reading of what a language switch should cover. |
| 2026-12-01 | App name is **Owlet$**: the title, the PWA manifest and the home-screen label. File names, the repo and storage keys stay `owlet`. | Owner's choice in the logo thread, after being told `$` is the dollar sign while the app uses baht. |
| 2026-12-01 | Logo and mascot pulled forward from P6: a chubby squinting owl tucked in a tilted, creased brick-red wallet with a gold edge, a green banknote wad and gold ฿ coins; gold ฿ eyes; brown `#5E4129` icon background. Assets in `public/icons/` (icon, maskable icon, favicon of the owl's head, apple-touch icon, `mascot.svg`) plus `public/manifest.webmanifest`. Green notes, brick red and a chubby owl are the owner's explicit picks over the brief's "no round cute owl" and owl-brown-only palette. Offline support and using the mascot in screens stay in P6. | Owner chose it over 11 rounds of drafts; a design-critique and accessibility review led to the separate crop-safe icon and the head-only favicon. |
| 2026-12-01 | P5 brief approved by the owner as drafted: สรุปเดือน is a 5th bottom-nav item (label สรุป); sharing sits under an opened saved bill; export and import live in a new ตั้งค่า › **ข้อมูล** tab; the backup reminder sits at the top of ยอดค้าง. | Owner's "โอเค" on the P5 draft. |
| 2026-12-01 | `html-to-image` 1.11.13 installed, for the receipt PNG. | Owner approved the install on a card. |
| 2026-12-01 | Import is strict: one failing record refuses the whole file and changes nothing. | Replacing with a file that is missing records would lose money; the owner approved "strict import as drafted". |
| 2026-12-01 | Backup reminder when never backed up shows "ยังไม่เคยสำรองข้อมูล" (no day count) once there is an entry. | Entries carry no time of saving, so a day count would be made up. |
| 2026-12-01 | In สรุปเดือน the rows by group are read-only (the draft said a tap opens the group). | Opening a group from another page fights the group page's own back-button handling; the figures are what the page is for. Can be added later. |
| 2026-12-01 | The shared image's file name keeps only Latin letters and digits of the title. | A browser dropped the whole name when it had Thai in it (seen in Chromium). |
| 2026-12-03 | Offline support is a small hand-written service worker (`src/pwa/serviceWorker.ts`), written into the build as `sw.js` by `vite-plugins/serviceWorker.ts`; `vite-plugin-pwa` is not installed. It caches every file of the build; opening the app tries the network for 3 seconds, then uses the cached copy; a new build replaces the old cache. No service worker in `npm run dev`. | Owner's choice on a card at the start of P6: no new dependency. |
| 2026-12-03 | The build uses relative paths (`base: './'`), so one build works at the root (preview) and under `/owlet/` on GitHub Pages. GitHub Actions (`.github/workflows/deploy.yml`) runs lint, typecheck, coverage and build on every PR and push, and deploys `main` to Pages. | P6 scope. Data on the Pages site lives in that site's browser storage, separate from a local preview; move it with a backup file. |
| 2026-12-03 | The mascot (`mascot.svg`, 96px, centred, decorative) sits above the one-line text of every empty state: ยอดค้าง (both tabs), ประวัติ, กลุ่ม, รายชื่อ and an empty month in สรุป. Shared component `src/ui/EmptyState.tsx`. | P6 "owl in the details". My reading: only empty states, nowhere else. |
| 2026-12-03 | "Coin-gold numbers" is read as a 2px coin-gold underline under the bill's grand total (หารบิล pinned bar). Gold stays a shape: amounts keep ink, rust or olive, and `gold-text` keeps meaning "needs attention". | P6 scope, read within DESIGN.md's "Gold Is Never Text" and status-colour rules. Owner to confirm. |
| 2026-12-03 | `npx impeccable@4.11.1 detect` on P6: 0 findings on `src/` and on the built app; `cream-palette` on `dist/index.html` (the pinned page background) added to the ignore list with the same reason. | Owner approved the download on a card. |
| 2026-12-03 | A friend can be added straight from บันทึกยืมเงิน (same field and rules as on หารบิล; saved at once, like there, even if the loan is then cancelled). The old "no friends, go split a bill" dead end is gone, and the empty ยอดค้าง text points to บันทึกยืมเงิน as well as หารบิล. | Owner asked that loans can be recorded on their own, without coming from a bill. impeccable detect: 0 on `src/`; the URL scan flags only the pinned cream background (`cream-palette`), ignored for the same reason as P6. |
| 2026-12-03 | Tapping the mascot throws coins and notes out of its wallet (`src/ui/Mascot.tsx`, `src/ui/moneyBurst.ts`, `.burst-piece` in `src/index.css`); the pieces reuse the coin and note drawn in `mascot.svg`. An exception to "no decorative motion", empty states only, off with reduced motion. | Owner's request. |
