import { ArrowLeft, Archive, ArchiveRestore, Check, Pencil, Trash2, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { formatBaht } from '../../domain/money'
import type { Entry, Group } from '../../domain/types'
import type { AppData } from '../../storage/parse'
import { PersonChip } from '../../ui/PersonChip'
import { focusAfterRender } from '../../ui/focus'
import { formatThaiDate } from '../../ui/format'
import { useExit } from '../../ui/useExit'
import { entryLabel } from '../balances/balances'
import { billTotal } from '../settings/history'
import { groupDebtRows, groupEntries } from './groups'

interface Props {
  data: AppData
  group: Group
  onClose: () => void
  onEdit: () => void
  /** Each returns false when it could not be saved. */
  onSimplify: (simplify: boolean) => boolean
  onArchive: (archived: boolean) => boolean
  onDelete: () => boolean
}

const amountOf = (entry: Entry) => (entry.kind === 'bill' ? billTotal(entry) : entry.amount)

export function GroupDetail({ data, group, onClose, onEdit, onSimplify, onArchive, onDelete }: Props) {
  const { leaving, leave } = useExit(onClose)
  const [asking, setAsking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [failed, setFailed] = useState(false)
  const members = group.memberIds.flatMap((id) => data.people.find((p) => p.id === id) ?? [])
  const debts = groupDebtRows(data.entries, group, data.people)
  const entries = groupEntries(data.entries, group.id)
  const simplified = group.simplify === true
  const settled = debts.length === 0

  function run(ok: boolean) {
    setFailed(!ok)
    return ok
  }

  return (
    <section className={`mx-auto w-full max-w-xl pb-6 ${leaving ? 'page-out' : 'page-in'}`} aria-labelledby="group-title">
      <button type="button" className="btn btn-quiet -ml-3" onClick={leave}>
        <ArrowLeft aria-hidden size={18} />
        กลุ่ม
      </button>

      <h1 id="group-title" className="mt-1 text-xl font-medium wrap-anywhere">
        {group.name || 'กลุ่มไม่มีชื่อ'}
      </h1>
      {group.archived && <p className="mt-1 text-sm">เก็บแล้ว ไม่ขึ้นตอนเลือกกลุ่มในบิล</p>}

      <div className="mt-3 flex flex-wrap gap-2" aria-label="สมาชิก">
        {members.map((person) => (
          <PersonChip key={person.id} person={person} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button id="group-edit" type="button" className="btn" onClick={onEdit}>
          <Pencil aria-hidden size={18} />
          แก้ชื่อ / สมาชิก
        </button>
      </div>

      {failed && (
        <p className="attention mt-3" role="alert">
          <TriangleAlert aria-hidden size={16} />
          <span>บันทึกไม่ได้ พื้นที่ในเครื่องอาจเต็ม ลองใหม่อีกที</span>
        </p>
      )}

      <h2 className="section mt-6 text-lg font-medium">ใครติดใคร</h2>
      {settled ? (
        <p className="settle flex items-center gap-2 py-2 font-medium text-paid">
          <Check aria-hidden size={20} />
          {entries.length === 0 ? 'ยังไม่มีรายการในกลุ่ม ตอนหารบิลเลือกกลุ่มนี้ได้' : 'เคลียร์หมดแล้ว'}
        </p>
      ) : (
        <ul>
          {debts.map(({ from, to, amount }) => (
            <li key={`${from.id}-${to.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line py-2">
              <span className="flex min-w-0 flex-[1_1_12rem] flex-wrap items-center gap-2">
                <PersonChip person={from} />
                <span className="text-sm">ติด</span>
                <PersonChip person={to} />
              </span>
              <span className="money flex-none text-debt">{formatBaht(amount)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-start gap-3">
        <button
          id="group-simplify"
          type="button"
          role="switch"
          aria-checked={simplified}
          aria-describedby="group-simplify-help"
          className={`btn flex-none ${simplified ? 'btn-primary' : ''}`}
          onClick={() => run(onSimplify(!simplified))}
        >
          {simplified && <Check aria-hidden size={18} />}
          ลดจำนวนการโอน
        </button>
        <p id="group-simplify-help" className="min-w-0 flex-1 text-sm">
          {simplified
            ? 'เปิดอยู่ รวมให้โอนน้อยครั้งที่สุด ยอดรวมของแต่ละคนเท่าเดิม ใครโอนให้ใครอาจต่างจากบิลจริง'
            : 'ปิดอยู่ แสดงตามบิลจริงทีละคู่ เปิดแล้วจะรวมให้โอนน้อยครั้งที่สุด'}
        </p>
      </div>

      <h2 className="section mt-6 text-lg font-medium">รายการในกลุ่ม</h2>
      {entries.length === 0 ? (
        <p className="py-3">ยังไม่มีรายการ</p>
      ) : (
        <ul>
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 border-b border-line py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-medium wrap-anywhere">{entryLabel(entry, data.entries)}</span>
                <span className="block text-sm">{formatThaiDate(entry.date)}</span>
              </span>
              <span className="money flex-none">{formatBaht(amountOf(entry))}</span>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section mt-6 text-lg font-medium">เก็บกลุ่ม</h2>
      {group.archived ? (
        <button type="button" className="btn mt-2" onClick={() => run(onArchive(false))}>
          <ArchiveRestore aria-hidden size={18} />
          เอากลับมา
        </button>
      ) : !settled ? (
        <p className="py-2">ยังมียอดค้างในกลุ่ม เก็บไม่ได้ เคลียร์ก่อนนะ</p>
      ) : asking ? (
        <div className="mt-2 rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
          <p className="wrap-anywhere">เก็บกลุ่ม “{group.name}”? รายการเดิมยังอยู่ เอากลับมาได้ภายหลัง</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (run(onArchive(true))) onClose()
              }}
            >
              เก็บ
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setAsking(false)
                focusAfterRender('group-archive')
              }}
            >
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <button id="group-archive" type="button" className="btn mt-2" onClick={() => setAsking(true)}>
          <Archive aria-hidden size={18} />
          เก็บกลุ่มนี้
        </button>
      )}

      <h2 className="section mt-6 text-lg font-medium">ลบกลุ่ม</h2>
      {deleting ? (
        <div className="mt-2 rounded-xl border-2 border-gold-text bg-paper p-3" role="alert">
          <p className="wrap-anywhere">
            ลบกลุ่ม “{group.name}”? บิล ยืม คืนในกลุ่ม ({entries.length} รายการ) ไม่หาย ย้ายไปเป็น “ไม่มีกลุ่ม” ลบแล้วกู้กลุ่มคืนไม่ได้
            {simplified && !settled && ' กลุ่มนี้เปิดลดจำนวนการโอนอยู่ ลบแล้วใครติดใครจะกลับเป็นตามบิลจริง ยอดรวมของแต่ละคนเท่าเดิม'}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (run(onDelete())) onClose()
              }}
            >
              ลบกลุ่ม
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setDeleting(false)
                focusAfterRender('group-delete')
              }}
            >
              ยกเลิก
            </button>
          </div>
        </div>
      ) : (
        <button id="group-delete" type="button" className="btn mt-2" onClick={() => setDeleting(true)}>
          <Trash2 aria-hidden size={18} />
          ลบกลุ่มนี้
        </button>
      )}
    </section>
  )
}
