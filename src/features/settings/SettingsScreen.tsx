import { CircleCheck, X } from 'lucide-react'
import type { Settings } from '../../domain/types'
import type { AppData } from '../../storage/parse'
import type { SaveResult } from '../../storage/repository'
import { Tabs } from '../../ui/Tabs'
import { focusAfterRender } from '../../ui/focus'
import { HistoryList, type HistoryActions } from './HistoryList'
import { DataSettings, type DataActions } from './DataSettings'
import { LanguageSettings } from './LanguageSettings'
import { PaymentSettings } from './PaymentSettings'
import { useT } from '../../i18n'

export type SettingsTab = 'history' | 'payment' | 'data' | 'language'

interface Props extends HistoryActions, DataActions {
  quarantineCount: number
  onExportRaw: () => void
  data: AppData
  tab: SettingsTab
  onTab: (tab: SettingsTab) => void
  /** A confirmation to show, e.g. after an edit was saved. */
  notice: string | null
  onDismissNotice: () => void
  onSetPromptPay: (id: string | null) => SaveResult<Settings>
}

export function SettingsScreen({ data, tab, onTab, notice, onDismissNotice, onSetPromptPay, quarantineCount, onExportRaw, onExport, onImport, persisted, ...history }: Props) {
  const t = useT()
  const tabs = [
    ['history', t.settings.tabHistory],
    ['payment', t.settings.tabPayment],
    ['data', t.settings.tabData],
    ['language', t.settings.tabLanguage],
  ] as const
  return (
    <div className="mx-auto w-full max-w-xl pb-6">
      <h1 className="sr-only">{t.settings.title}</h1>
      <Tabs label={t.settings.title} tabs={tabs} value={tab} panelId="settings-panel" onChange={onTab} />

      {notice && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-line bg-paper py-1 pl-3" role="status">
          <CircleCheck aria-hidden size={20} className="flex-none text-primary" />
          <p className="min-w-0 flex-1 wrap-anywhere">{notice}</p>
          <button
            type="button"
            className="btn btn-quiet btn-icon"
            aria-label={t.close}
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
        ) : tab === 'payment' ? (
          <PaymentSettings settings={data.settings} onSetPromptPay={onSetPromptPay} />
        ) : tab === 'data' ? (
          <DataSettings
            data={data}
            quarantineCount={quarantineCount}
            onExportRaw={onExportRaw}
            onExport={onExport}
            onImport={onImport}
            persisted={persisted}
          />
        ) : (
          <LanguageSettings />
        )}
      </div>
    </div>
  )
}
