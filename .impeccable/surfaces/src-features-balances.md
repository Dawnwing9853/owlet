---
version: 1
slug: "src-features-balances"
primary_target: "src/features/balances"
related_targets: ["src/features/settings/PaymentSettings.tsx"]
---

# Balances screen (ยอดค้าง), Phase 3 scope

Mode: Operate. Brief approved by the owner on 2026-12-01 (the draft is summarised here; the behaviour is in docs/SPEC.md, screen 1, Ledger, Sharing and Motion).

- Job: see who owes whom, tell a friend, and write down money coming back or going out.
- Success: the two totals are readable first; marking someone paid is one tap and can be undone; a friend can be shown a QR and the amount.
- Out of scope now: groups (P4), sharing images and LINE (P5), editing loans and repayments (delete and re-enter).

## Direction contract

THESIS: A plain list of people and amounts with the totals above it. It refuses charts, avatars and anything that isn't who owes what.

OWN-WORLD: The incumbent system: the same tabs, buttons, name chips and sheets as the bill and settings screens.

STORY: Open the app on ยอดค้าง, see the totals, tap จ่ายแล้ว on a friend who just paid, or open them to copy a reminder or show the QR.

FIRST VIEWPORT: Two totals (คนอื่นติดเรา, เราติดคนอื่น in debt rust), the sub-tabs รายคน and รายบิล, then the people, biggest amount first, each with a จ่ายแล้ว button. Bottom navigation below.

FORM: Narrow, precisely specified extension; shaped directly. seed: none (pinned) "same tabs, buttons, chips and sheets as the other screens".

FINISH: not yet reviewed with `/impeccable critique`, `audit` or the anti-slop gate; see docs/reports/phase-3.md.
