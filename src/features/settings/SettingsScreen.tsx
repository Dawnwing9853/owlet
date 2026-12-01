import { CircleCheck, X } from 'lucide-react'
import type { Person, PersonId, Settings } from '../../domain/types'
import type { AppData } from '../../storage/parse'
import type { SaveResult } from '../../storage/repository'
import { Tabs } from '../../ui/Tabs'
import { focusAfterRender } from '../../ui/focus'
import { FriendsList } from './FriendsList'
import { HistoryList, type HistoryActions } from './HistoryList'
import { PaymentSettings } from './PaymentSettings'

export type SettingsTab = 'history' | 'friends' | 'payment'

const TABS = [
  ['history', 'ประวัติ'],
  ['friends', 'เพื่อน'],
  ['payment', 'พร้อมเพย์'],
] as const

interface Props extends HistoryActions {
  data: AppData
  tab: SettingsTab
  onTab: (tab: SettingsTab) => void
  /** A confirmation to show, e.g. after an edit was saved. */
  notice: string | null
  onDismissNotice: () => void
  onRename: (id: PersonId, name: string) => SaveResult<Person>
  onSetPromptPay: (id: string | null) => SaveResult<Settings>
  onSetQr: (dataUrl: string | null) => SaveResult<Settings>
}

export function SettingsScreen({ data, tab, onTab, notice, onDismissNotice, onRename, onSetPromptPay, onSetQr, ...history }: Props) {
  return (
    <div className="mx-auto w-full max-w-xl pb-6">
      <h1 className="sr-only">ตั้งค่า</h1>
      <Tabs label="ตั้งค่า" tabs={TABS} value={tab} panelId="settings-panel" onChange={onTab} />

      {notice && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-line bg-paper py-1 pl-3" role="status">
          <CircleCheck aria-hidden size={20} className="flex-none text-primary" />
          <p className="min-w-0 flex-1 wrap-anywhere">{notice}</p>
          <button
            type="button"
            className="btn btn-quiet btn-icon"
            aria-label="ปิด"
            onClick={() => {
              onDismissNotice()
              focusAfterRender(`tab-${tab}`)
            }}
          >
            <X aria-hidden size={18} />
          </button>
        </div>
      )}

      <div id="settings-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'history' ? (
          <HistoryList data={data} {...history} />
        ) : tab === 'friends' ? (
          <FriendsList people={data.people} onRename={onRename} onGoToBill={history.onGoToBill} />
        ) : (
          <PaymentSettings settings={data.settings} onSetPromptPay={onSetPromptPay} onSetQr={onSetQr} />
        )}
      </div>
    </div>
  )
}
