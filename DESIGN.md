---
name: Owlet
description: A plain Thai bill splitter. Parchment, espresso ink, owl-brown actions and a thermal receipt.
colors:
  bg: "#FBF7F1"
  paper: "#FFFFFF"
  ink: "#2B1D14"
  primary: "#6B4A2F"
  line: "#B8916A"
  edge: "#AA845E"
  gold: "#D4A017"
  gold-text: "#8A6508"
  debt: "#B23A1E"
  paid: "#4F6B2E"
typography:
  body:
    fontFamily: "Owlet Digits, Mitr, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  title:
    fontFamily: "Owlet Digits, Mitr, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 500
    lineHeight: 1.5
  label:
    fontFamily: "Owlet Digits, Mitr, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
  money:
    fontFamily: "Noto Sans Thai, Mitr, sans-serif"
    fontWeight: 500
    fontFeature: "tnum"
  money-total:
    fontFamily: "Noto Sans Thai, Mitr, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: "2.25rem"
    fontFeature: "tnum"
rounded:
  control: "10px"
  panel: "12px"
  sheet: "16px"
  pill: "999px"
spacing:
  tight: "6px"
  sm: "8px"
  chips: "10px"
  md: "12px"
  page: "16px"
components:
  button:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "6px 14px"
    height: "44px"
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    height: "52px"
  button-action:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary}"
    rounded: "{rounded.control}"
  button-suggestion:
    backgroundColor: "{colors.bg}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
  field:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "44px"
  chip:
    typography: "{typography.body}"
    rounded: "{rounded.pill}"
    height: "32px"
    padding: "2px 12px"
  chip-toggle:
    rounded: "{rounded.pill}"
    height: "44px"
---

# Design System: Owlet

## Overview

**Creative North Star: "The receipt you can check"**

Owlet is a tool for copying a paper receipt into a phone and being sure nothing is missing. The screen is plain: a near-white parchment page, espresso text, owl-brown actions and hairline dividers. The two things that carry colour are people (30 name-chip colours) and states that need attention. The bill preview looks like a receipt off a thermal printer, black on white with dashed rules and a torn edge.

The owner enters bills at home, usually for 9 or more people, and sometimes at the table with one hand. Completeness comes before speed, so the grand total and whatever still blocks saving are always on screen.

The app icon, favicon and mascot exist (`public/icons/`, chosen by the owner on 2026-12-01): a squinting owl with gold ฿ eyes in a gold-edged brick-red wallet. Since Phase 6 the mascot sits above every empty state (`src/ui/EmptyState.tsx`), and the bill's grand total has a coin-gold underline. The icon's own colours (brick red, banknote green) belong to the artwork only and are not UI tokens.

**Key Characteristics:**
- Light only. This is intentional.
- Flat surfaces, divided by lines and space. The receipt is the one lifted object.
- Thai interface text in Mitr; every digit in Noto Sans Thai.
- 44px targets, 16px inputs.
- No decorative motion, with one exception: tapping the mascot throws coins and notes (owner's request).

The values live in `src/index.css`; fonts in `src/ui/fonts.css`. If this file and the code disagree, the code is right.

## Colors

Owl feathers and one gold coin, on near-white.

### Primary
- **Owl brown** (`primary`): primary buttons, quiet-button text, focus rings, checkboxes and the caret. Also the "เรา" chip.

### Secondary
- **Coin gold** (`gold`): the active tab underline, the current-page pill in the bottom nav, the underline under the bill's grand total and the text-selection tint. Shapes only.

### Neutral
- **Parchment** (`bg`): the page. Near-white, not cream-yellow.
- **Paper white** (`paper`): fields, buttons, notices and the receipt.
- **Espresso** (`ink`): all body text.
- **Feather tan** (`line`): dividers and container outlines.
- **Darker tan** (`edge`): borders of fields and buttons.

### Status
- **Attention gold** (`gold-text`): anything the owner must act on, always with a warning icon.
- **Debt rust** (`debt`): every amount still open between me and a friend, in either direction. The words ติดเรา / เราติด say which way it runs, so the colour never has to.
- **Settled olive** (`paid`): settled money only. Reserved for Phase 3.

### Person colours
30 slots in `--person-N-bg` / `--person-N-fg`. Slots 0-14 are soft chips with dark text, 15-29 solid chips with white text, all at 6:1 or better. A person stores the slot number, never a hex value. "เรา" is not a slot.

### Named Rules
**The Gold Is Never Text Rule.** `gold` is for shapes. Text that must read as gold uses `gold-text`.

**The Status Colour Rule.** Rust means money owed and olive means money settled. A saved or deleted notice uses owl brown.

**The Chips Only Rule.** Person colours appear on name chips only: never on amounts, status or the receipt.

**The 3:1 Border Rule.** Where a border is what shows that something can be typed in or pressed, it uses `edge`. `line` is 2.7:1 and only divides.

## Typography

**Text Font:** Mitr 400 and 500, self-hosted, Thai and Latin subsets.
**Digit and Money Font:** Noto Sans Thai (digits 400 and 500; money 500 and 600).

**Character:** a rounded, loopless Thai face for words, and plain, equal-width numerals for anything counted.

### Hierarchy
- **Title** (500, 18px, 1.5): section headings, tabs, the receipt's total line. Recovery screen heading is 20px.
- **Body** (400, 16px, 1.6): everything read or typed, and every line that holds a person's name.
- **Label** (400, 14px): dates, head counts, hints and field errors that name nobody. Also the bottom-nav captions.
- **Money** (500, tabular): amounts, never wrapped.
- **Total** (600, 28px): the pinned grand total.

### Named Rules
**The Digits Are Noto Rule.** Mitr draws zero with a slash. A digits-only face (U+0030-0039, "Owlet Digits") sits before Mitr in the text stack.

**The Names At 16 Rule.** A person's name is never smaller than 16px, in chips, receipt lines, status messages or notices.

**The Room For Thai Rule.** Line height is at least 1.5, so vowels and tone marks are never clipped.

**The Whole Phrase Rule.** Where a Thai break would change the meaning, keep the phrase together ("ลบแล้วกู้คืนไม่ได้", "ยอดยังไม่รวม").

## Layout

One column, 16px page padding, at most 576px wide. From 1024px the bill screen becomes two columns (form, then a 380px receipt that stays in view) inside 1024px.

Groups are separated by a 1px divider and 16px of space, not by cards. Rows in lists are divided by lines. Chips wrap with 10px gaps.

A bar pinned above the bottom navigation holds the grand total (label over amount), the save button and one full-width status line. It keeps that shape in every state. When a total is too wide, the button moves below it. A failed save replaces the status line. The multi-select bar and the one-step undo bar stack above it.

The page keeps scroll padding equal to the bar's measured height, so a focused field is never left behind it, even with 200% text.

On touch screens the bottom navigation steps aside while a text field is focused, and returns 0.4s after, so the save button doesn't move under a finger.

## Elevation & Depth

Flat. Depth comes from white surfaces on parchment and from borders.

### Shadow Vocabulary
- **Receipt lift** (`drop-shadow-sm`): the receipt only.
- **Sheet backdrop** (`rgb(43 29 20 / 55%)`): behind the bottom sheet.

### Named Rules
**The Border Or Shadow Rule.** A surface declares its edge once. Nothing has both a border and a soft shadow.

## Shapes

Controls have 10px corners, notices and prompts 12px, the bottom sheet 16px at the top. People are pills; nothing else is, apart from the current-page marker in the nav, so a pill reads as a person. The receipt has a zigzag bottom edge cut with a CSS mask and dashed section rules.

## Components

Quiet, solid controls. State is shown by shape, icon and words, not colour alone.

### Buttons
- **Plain:** white, 1.5px `edge` border, weight 500, at least 44px.
- **Primary:** owl brown, white text. One per view.
- **Blocked primary:** white with a 2px brown outline. It still works: pressing it goes to the problem.
- **Inactive primary:** pale tan fill, no border. It does nothing yet ("เลือกคนก่อน").
- **Action** (adds to the bill): brown border and brown text.
- **Suggestion** (fills a field with a likely value, e.g. the full amount owed): no white fill, weight 400.
- **Quiet:** no border, brown text.
- **Used up** ("มาครบทุกคนแล้ว"): plain text with its icon, flush left, kept in place so focus has somewhere to be.
- **Press / focus:** scale 0.96 while pressed; 3px brown outline, offset 2px, on keyboard focus. Full-width list rows don't scale.

### Chips
- **Name chip:** pill in the person's colour, 16px, truncated with an ellipsis.
- **Toggle chip:** at least 44px, with an empty circle or a check. Selected adds an inset ring (2px espresso, then 1.5px white), so neighbours never crowd.

### Cards / Containers
No general card. Notices and prompts are white boxes with 12px corners: a 1px `line` outline for confirmations of what happened, a 2px `gold-text` outline when a decision is needed. A quarantine banner uses the latter and cannot be dismissed.

### Inputs / Fields
White, 1.5px `edge` border, 10px corners, 16px text, ellipsis for long values. Invalid: 2px `gold-text` border and a message with a warning icon under the whole row, so nothing beside the field moves. Money fields use the money face, align right and ask for the decimal keypad.

### Navigation
Bottom bar with two items, icon over a 14px label. The current one has a gold pill behind its icon and weight 500. Sub-pages and bill steps are full-width tabs with a 4px gold underline.

### The receipt
Centred title and date, then items with who shared each (indented under the item; more than four people show as a count), totals, each person's amount with an expandable breakdown, and who paid. Black on white, no person colours.

## Do's and Don'ts

### Do:
- **Do** keep the grand total and the blocker visible while a bill is typed.
- **Do** show every amount with two decimals.
- **Do** move focus somewhere sensible when the focused control disappears.
- **Do** use lucide icons, one stroke weight.
- **Do** test with real Thai strings and long names, at 320px and 375px, with 30 people.

### Don't:
- **Don't** add a dark theme without a new decision.
- **Don't** use cards, stat tiles, gradients, glass or glow.
- **Don't** put gold text on a light background.
- **Don't** show state by colour alone.
- **Don't** use the mascot outside empty states, or draw new owl art in the UI.

## Motion (P3, written by the agent; wording to be confirmed by the owner)

Three lengths and two curves, defined in `src/index.css`: press `--dur-press` 100 ms, arrive `--dur-in` 220 ms, leave `--dur-out` 150 ms; `--ease-out` for arriving, `--ease-in` for leaving. Only `transform` and `opacity` move. Rules and exceptions are in docs/SPEC.md, Motion.

The one decorative motion: tapping the mascot (`src/ui/Mascot.tsx`) throws 12 coins and notes from its wallet, the same coin and note as in `mascot.svg`, over 800 ms. Off with reduced motion.
