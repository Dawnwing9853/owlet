// What the bill screen holds while it's being typed. Pure: no React, no storage.
import { isCalendarDate } from '../../domain/date'
import { MAX_SATANG, formatBaht, parseBaht, toDecimalString } from '../../domain/money'
import { computeBill, type BillBreakdown, type BillDraft, type BillIssue } from '../../domain/split'
import type { Bill, PersonId, Satang } from '../../domain/types'
import type { BillInput } from '../../storage/repository'
import { ME_ID } from '../../storage/schema'
import { msg } from '../../i18n'

export interface ItemRow {
  id: string
  name: string
  /** Exactly what was typed, so bad input is never silently changed. */
  priceText: string
  sharedBy: PersonId[]
  /** See `BillItem.followsPeople`. */
  followsPeople?: boolean
}

export interface BillForm {
  /** Set when editing a saved bill. */
  id?: string
  /** Chosen with the group picker on หารบิล. */
  groupId?: string
  note?: string
  title: string
  date: string
  peopleIds: PersonId[]
  items: ItemRow[]
  serviceOn: boolean
  servicePctText: string
  vat: boolean
  discountText: string
  payerMode: 'me' | 'many'
  payerTexts: Record<PersonId, string>
}

const DEFAULT_SERVICE_PCT = '10'

const blankRow = (id: string): ItemRow => ({ id, name: '', priceText: '', sharedBy: [] })

export const isBlankRow = (row: ItemRow): boolean =>
  row.name.trim() === '' && row.priceText.trim() === '' && row.sharedBy.length === 0

export function emptyForm(today: string, rowId: string): BillForm {
  return {
    title: '',
    date: today,
    peopleIds: [ME_ID],
    items: [blankRow(rowId)],
    serviceOn: true,
    servicePctText: DEFAULT_SERVICE_PCT,
    vat: false,
    discountText: '',
    payerMode: 'me',
    payerTexts: {},
  }
}

// ---- reading what was typed

/** 0–100 with up to 2 decimals, or NaN so the bill reports it. */
export function parseServicePct(text: string): number {
  const trimmed = text.trim()
  if (!/^(?=\.?\d)\d{0,3}(\.\d{0,2})?$/.test(trimmed)) return Number.NaN
  const value = Number(trimmed)
  return value <= 100 ? value : Number.NaN
}

/** Empty means "nothing", anything else unreadable stays invalid. */
const optionalAmount = (text: string): Satang => (text.trim() === '' ? 0 : (parseBaht(text) ?? Number.NaN))

export function priceError(row: ItemRow): string | null {
  if (isBlankRow(row)) return null
  if (row.priceText.trim() === '') return msg().problem.priceMissing
  return parseBaht(row.priceText) === null ? msg().numberHint('1500') : null
}

export function amountError(text: string): string | null {
  return Number.isNaN(optionalAmount(text)) ? msg().numberHint('1500') : null
}

/** The bill as the domain sees it, plus the live calculation. */
export function evaluate(form: BillForm): { draft: BillDraft; breakdown: BillBreakdown } {
  const draft: BillDraft = {
    items: form.items
      .filter((row) => !isBlankRow(row))
      .map((row) => ({
        id: row.id,
        name: row.name.trim(),
        price: parseBaht(row.priceText) ?? Number.NaN,
        sharedBy: row.sharedBy,
        ...(row.followsPeople ? { followsPeople: true } : {}),
      })),
    servicePct: form.serviceOn ? parseServicePct(form.servicePctText) : 0,
    vat: form.vat,
    discount: optionalAmount(form.discountText),
    payers: {},
  }
  if (form.payerMode === 'me') {
    draft.payers = { [ME_ID]: computeBill(draft).totals.total }
  } else {
    draft.payers = Object.fromEntries(
      form.peopleIds
        .map((id) => [id, optionalAmount(form.payerTexts[id] ?? '')] as const)
        .filter(([, paid]) => paid !== 0),
    )
  }
  return { draft, breakdown: computeBill(draft) }
}

export interface Problem {
  message: string
  step: 'items' | 'share'
  /** The row to go to, if the problem belongs to one. */
  rowId?: string
  /** Whose payment to go to. */
  personId?: PersonId
  /** True when the shown total leaves something out. */
  totalIncomplete: boolean
}

/** The one thing to say next to the save button. Null means it can be saved. */
export function firstProblem(
  form: BillForm,
  breakdown: BillBreakdown,
  nameOf: (id: PersonId) => string | undefined = () => undefined,
): Problem | null {
  const at = (step: Problem['step'], message: string, totalIncomplete = false, rowId?: string): Problem => ({
    message,
    step,
    totalIncomplete,
    ...(rowId === undefined ? {} : { rowId }),
  })
  const t = msg().problem
  const has = (type: BillIssue['type']) => breakdown.issues.some((issue) => issue.type === type)

  if (!isCalendarDate(form.date)) return at('items', t.enterDate)
  if (has('no-items')) return at('items', t.addItems)

  const filled = form.items.filter((row) => !isBlankRow(row))
  const missing = filled.filter((row) => row.priceText.trim() === '')
  if (missing.length > 0) {
    return at('items', t.missingPrices(missing.length), true, missing[0]!.id)
  }
  const unreadable = filled.filter((row) => parseBaht(row.priceText) === null)
  if (unreadable.length > 0) {
    return at('items', t.badPrices(unreadable.length), true, unreadable[0]!.id)
  }
  if (has('invalid-service-pct')) return at('items', t.badServicePct, true)
  if (has('invalid-discount')) return at('items', t.badDiscount, true)
  if (has('discount-exceeds-subtotal')) return at('items', t.discountTooBig)
  if (has('total-too-large')) return at('items', t.totalTooLarge(formatBaht(MAX_SATANG)))

  const unshared = breakdown.issues.flatMap((i) => (i.type === 'unshared-item' ? [i.itemId] : []))
  if (unshared.length > 0) {
    return at('share', t.unshared(unshared.length), false, unshared[0])
  }
  for (const issue of breakdown.issues) {
    if (issue.type === 'invalid-payment') {
      const name = nameOf(issue.personId)
      const message = name === undefined ? t.badPayerAnon : t.badPayer(name)
      return { ...at('share', message), personId: issue.personId }
    }
  }
  for (const issue of breakdown.issues) {
    if (issue.type === 'payer-mismatch') {
      return at(
        'share',
        issue.difference > 0
          ? t.payersShort(formatBaht(issue.difference))
          : t.payersOver(formatBaht(-issue.difference)),
      )
    }
  }
  return breakdown.issues.length > 0 ? at('items', t.cannotSave) : null
}

export function sharerSummary(sharedBy: readonly PersonId[], peopleIds: readonly PersonId[]) {
  if (sharedBy.length === 0) return { kind: 'none', text: msg().problem.nobodyShares } as const
  const everyone = sharedBy.length === peopleIds.length && peopleIds.every((id) => sharedBy.includes(id))
  return everyone
    ? ({ kind: 'all', text: msg().problem.everyone(peopleIds.length) } as const)
    : ({ kind: 'some', text: msg().problem.some(sharedBy.length, peopleIds.length) } as const)
}

// ---- changes

const mapRows = (form: BillForm, change: (row: ItemRow) => ItemRow): BillForm => ({
  ...form,
  items: form.items.map(change),
})

export const updateRow = (form: BillForm, rowId: string, patch: Partial<Omit<ItemRow, 'id'>>): BillForm =>
  mapRows(form, (row) => (row.id === rowId ? { ...row, ...patch } : row))

export const addRow = (form: BillForm, rowId: string): BillForm => ({
  ...form,
  items: [...form.items, blankRow(rowId)],
})

/** `spareId` is used if this was the last row, so there is always one to type in. */
export function removeRow(form: BillForm, rowId: string, spareId: string): BillForm {
  const items = form.items.filter((row) => row.id !== rowId)
  return { ...form, items: items.length > 0 ? items : [blankRow(spareId)] }
}

export function splitWholeBill(form: BillForm, rowId: string): BillForm {
  const row: ItemRow = {
    id: rowId,
    name: msg().bill.wholeBillName,
    priceText: '',
    sharedBy: [...form.peopleIds],
    followsPeople: true,
  }
  return { ...form, items: [...form.items.filter((r) => !isBlankRow(r)), row] }
}

export function addPerson(form: BillForm, personId: PersonId): BillForm {
  if (form.peopleIds.includes(personId)) return form
  return {
    ...mapRows(form, (row) => (row.followsPeople ? { ...row, sharedBy: [...row.sharedBy, personId] } : row)),
    peopleIds: [...form.peopleIds, personId],
  }
}

export const selectEveryone = (form: BillForm, personIds: readonly PersonId[]): BillForm =>
  personIds.reduce(addPerson, form)

/**
 * Files the bill in a group (`null`: no group). Choosing a group brings its
 * members into the bill; leaving one takes nobody out.
 */
export function setGroup(form: BillForm, groupId: string | null, memberIds: readonly PersonId[]): BillForm {
  const { groupId: _, ...rest } = form
  if (groupId === null) return rest
  return memberIds.reduce(addPerson, { ...rest, groupId })
}

export function personUsage(form: BillForm, personId: PersonId) {
  return {
    items: form.items.filter((row) => row.sharedBy.includes(personId)).length,
    paid: form.payerMode === 'many' && (form.payerTexts[personId] ?? '').trim() !== '',
  }
}

export function removePerson(form: BillForm, personId: PersonId): BillForm {
  const { [personId]: _, ...payerTexts } = form.payerTexts
  return {
    ...mapRows(form, (row) => ({ ...row, sharedBy: row.sharedBy.filter((id) => id !== personId) })),
    peopleIds: form.peopleIds.filter((id) => id !== personId),
    payerTexts,
  }
}

/** Once the owner picks who shares a row, it stops following the bill's people. */
function sharedByHand(row: ItemRow, sharedBy: PersonId[]): ItemRow {
  const { followsPeople: _, ...rest } = row
  return { ...rest, sharedBy }
}

export const toggleSharer = (form: BillForm, rowId: string, personId: PersonId): BillForm =>
  mapRows(form, (row) => {
    if (row.id !== rowId) return row
    const sharedBy = row.sharedBy.includes(personId)
      ? row.sharedBy.filter((id) => id !== personId)
      : [...row.sharedBy, personId]
    return sharedByHand(row, sharedBy)
  })

/** Replaces who shares each of these rows. */
export const setSharers = (form: BillForm, rowIds: readonly string[], personIds: readonly PersonId[]): BillForm =>
  mapRows(form, (row) => (rowIds.includes(row.id) ? sharedByHand(row, [...personIds]) : row))

export function setPayerMode(form: BillForm, payerMode: BillForm['payerMode'], total: Satang): BillForm {
  const untouched = Object.keys(form.payerTexts).length === 0
  if (payerMode === 'many' && untouched && total > 0) {
    return {
      ...addPerson(form, ME_ID),
      payerMode,
      payerTexts: { [ME_ID]: toDecimalString(total) },
    }
  }
  return { ...form, payerMode }
}

// ---- saved bills

export function fromBill(bill: Bill, spareRowId: string): BillForm {
  const involved = new Set([
    ...bill.items.flatMap((item) => item.sharedBy),
    ...Object.keys(bill.owed),
    ...Object.keys(bill.payers),
  ])
  const peopleIds = [...involved].sort((a, b) => Number(b === ME_ID) - Number(a === ME_ID))
  const payers = Object.entries(bill.payers)
  const iPaidAll = payers.length === 1 && payers[0]![0] === ME_ID
  const rows = bill.items.map((item) => ({
    id: item.id,
    name: item.name,
    priceText: toDecimalString(item.price),
    sharedBy: [...item.sharedBy],
    ...(item.followsPeople ? { followsPeople: true } : {}),
  }))

  return {
    id: bill.id,
    ...(bill.groupId === undefined ? {} : { groupId: bill.groupId }),
    ...(bill.note === undefined ? {} : { note: bill.note }),
    title: bill.title,
    date: bill.date,
    peopleIds,
    items: rows.length > 0 ? rows : [blankRow(spareRowId)],
    serviceOn: bill.servicePct > 0,
    servicePctText: bill.servicePct > 0 ? String(bill.servicePct) : DEFAULT_SERVICE_PCT,
    vat: bill.vat,
    discountText: bill.discount > 0 ? toDecimalString(bill.discount) : '',
    payerMode: iPaidAll ? 'me' : 'many',
    payerTexts: iPaidAll ? {} : Object.fromEntries(payers.map(([id, paid]) => [id, toDecimalString(paid)])),
  }
}

/** What to hand to `repository.saveBill`, which works out `owed` itself. */
export function toBillInput(form: BillForm, draft: BillDraft): BillInput {
  return {
    ...draft,
    ...(form.id === undefined ? {} : { id: form.id }),
    ...(form.groupId === undefined ? {} : { groupId: form.groupId }),
    ...(form.note === undefined ? {} : { note: form.note }),
    title: form.title.trim(),
    date: form.date,
  }
}
