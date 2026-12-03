import { useEffect, useState } from 'react'
import { backupNag, nagHidden } from './domain/backup'
import { toLocalDate } from './domain/date'
import { formatBaht } from './domain/money'
import type { Bill } from './domain/types'
import { SummaryScreen } from './features/summary/SummaryScreen'
import { BalancesScreen } from './features/balances/BalancesScreen'
import { GroupsScreen } from './features/groups/GroupsScreen'
import { BillScreen } from './features/bill/BillScreen'
import { emptyForm } from './features/bill/billForm'
import {
  afterDelete,
  afterSave,
  changeForm,
  currentForm,
  hasUnsavedChanges,
  needsDiscard,
  newWorkspace,
  startEdit,
  stopEdit,
} from './features/bill/workspace'
import { billTotal } from './features/settings/history'
import type { ExportOutcome } from './features/settings/DataSettings'
import { SettingsScreen, type SettingsTab } from './features/settings/SettingsScreen'
import { newId } from './storage/ids'
import { quarantineNotice } from './storage/messages'
import type { AppData } from './storage/parse'
import { createRepository, type KeyValueStore, type SaveResult } from './storage/repository'
import { BackupBanner } from './ui/BackupBanner'
import { BottomNav, type View } from './ui/BottomNav'
import { readNagHiddenAt, writeNagHiddenAt } from './ui/backupNag'
import { downloadText } from './ui/download'
import { focusAfterRender } from './ui/focus'
import { formatDate } from './ui/format'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { QuarantineBanner } from './ui/QuarantineBanner'
import { RecoveryScreen } from './ui/RecoveryScreen'
import { msg, useT } from './i18n'

/** Reading `localStorage` can itself throw, e.g. when site data is blocked. */
const browserStorage: KeyValueStore = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
}

const repository = createRepository(browserStorage)
const boot = repository.initialize()

/**
 * Asks the browser not to clear our data, on every start until it says yes
 * (it may say yes later, once the app has been used). Null when the browser
 * can't tell, e.g. on plain http.
 */
async function keepDataSafe(): Promise<boolean | null> {
  try {
    if (!navigator.storage?.persisted) return null
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return null
  }
}

function exportRaw() {
  downloadText(repository.exportRaw(), `owlet-raw-${toLocalDate(new Date())}.json`)
}

function reset() {
  repository.reset()
  location.reload()
}

const today = () => toLocalDate(new Date())

type Started = { tab: SettingsTab; notice: string }

function Ready({
  initial,
  start,
  onRestored,
}: {
  initial: Extract<typeof boot, { status: 'ok' }>
  /** Where to land when the app starts over, e.g. after an import. */
  start?: Started
  onRestored: (data: AppData) => void
}) {
  const t = useT()
  const [data, setData] = useState<AppData>(initial.data)
  const [workspace, setWorkspace] = useState(() => newWorkspace(today(), newId('i')))
  const [view, setView] = useState<View>(start ? 'settings' : 'balances')
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(start?.tab ?? 'history')
  const [notice, setNotice] = useState<string | null>(start?.notice ?? null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [nagHiddenAt, setNagHiddenAt] = useState(readNagHiddenAt)
  // The clock the reminder goes by. Read again whenever the app comes back to the front.
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [backedUp, setBackedUp] = useState<{ fileName: string; recorded: boolean } | null>(null)
  useEffect(() => {
    void keepDataSafe().then(setPersisted)
    const refresh = () => document.visibilityState === 'visible' && setNowMs(Date.now())
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [])
  const quarantine = initial.quarantine
  const banner = quarantineNotice(quarantine, formatDate)
  const form = currentForm(workspace)
  const editing = workspace.edit
    ? { id: workspace.edit.form.id!, title: workspace.edit.original.title || t.untitledBill }
    : null

  function keep<T>(result: SaveResult<T>): SaveResult<T> {
    if (result.ok) setData(result.data)
    return result
  }

  function show(next: View) {
    setView(next)
    setNotice(null)
    window.scrollTo({ top: 0 })
  }

  /** Saves the backup file and remembers when. */
  function exportBackup(): ExportOutcome {
    const result = repository.exportBackup(Date.now())
    if (!result.ok) return { ok: false }
    const fileName = `owlet-backup-${today()}.json`
    downloadText(result.text, fileName)
    if (result.recorded) setData(result.data)
    return { ok: true, recorded: result.recorded, fileName }
  }

  const nag = backupNag(data.settings, data.entries.length, nowMs)
  const showNag = nag !== null && !nagHidden(nagHiddenAt, nowMs)

  function backToHistory(message: string | null) {
    show('settings')
    setSettingsTab('history')
    setNotice(message)
  }

  function onSaved(bill: Bill) {
    const wasEdit = workspace.edit !== null
    setWorkspace(afterSave(workspace, emptyForm(today(), newId('i'))))
    if (wasEdit) backToHistory(t.app.savedEdit(bill.title || t.billWord, formatBaht(billTotal(bill))))
    else window.scrollTo({ top: 0 })
  }

  return (
    <div className="pb-(--nav-h)">
      <main className="mx-auto flex min-h-[calc(100dvh-var(--nav-h))] w-full max-w-xl flex-col px-4 pt-3 lg:max-w-5xl">
        {banner && <QuarantineBanner notice={banner} onExport={exportRaw} />}

        {/* All stay mounted, so switching pages keeps what's half typed. */}
        <div hidden={view !== 'balances'}>
          {(showNag || backedUp) && (
            <BackupBanner
              nag={showNag ? nag : null}
              done={backedUp}
              onBackUp={() => {
                const result = exportBackup()
                if (result.ok) setBackedUp({ fileName: result.fileName, recorded: result.recorded })
                return result.ok
              }}
              onDismiss={() => {
                if (backedUp) return setBackedUp(null)
                const at = Date.now()
                writeNagHiddenAt(at)
                setNagHiddenAt(at)
                setNowMs(at)
              }}
            />
          )}
          <BalancesScreen
            data={data}
            active={view === 'balances'}
            onRepay={(personId, amount) => keep(repository.recordRepayment(personId, amount, today()))}
            onMarkBillPaid={(billId, personId) => keep(repository.markBillPaid(billId, personId, today()))}
            onSaveLoan={(input) => keep(repository.saveLoan(input))}
            onAddPerson={(name) => keep(repository.addPerson(name))}
            onDeleteEntries={(ids) => keep(repository.deleteEntries(ids))}
            onGoToBill={() => show('bill')}
            onGoToSettings={() => {
              show('settings')
              setSettingsTab('payment')
            }}
          />
        </div>
        <div className="flex flex-1 flex-col" hidden={view !== 'bill'}>
          <BillScreen
            key={form.id ?? 'new'}
            data={data}
            form={form}
            onChange={(next) => setWorkspace((ws) => changeForm(ws, next))}
            editing={
              editing && {
                title: editing.title,
                changed: hasUnsavedChanges(workspace),
                onStop: () => {
                  setWorkspace(stopEdit(workspace))
                  backToHistory(null)
                },
              }
            }
            onSaveBill={(input) => keep(repository.saveBill(input))}
            onSaved={onSaved}
            onAddPerson={(name) => keep(repository.addPerson(name))}
          />
        </div>
        <div hidden={view !== 'groups'}>
          <GroupsScreen
            data={data}
            active={view === 'groups'}
            onCreate={(input) => keep(repository.addGroup(input))}
            onUpdate={(id, input) => keep(repository.updateGroup(id, input))}
            onSimplify={(id, simplify) => keep(repository.setGroupSimplify(id, simplify))}
            onArchive={(id, archived) => keep(repository.setGroupArchived(id, archived))}
            onAddPerson={(name) => keep(repository.addPerson(name))}
            onRename={(id, name) => keep(repository.renamePerson(id, name))}
            onDelete={(id) => keep(repository.deleteGroup(id))}
            onGoToBill={() => show('bill')}
          />
        </div>
        <div hidden={view !== 'summary'}>
          <SummaryScreen data={data} onGoToBill={() => show('bill')} />
        </div>
        <div hidden={view !== 'settings'}>
          <SettingsScreen
            data={data}
            tab={settingsTab}
            onTab={(tab) => {
              setSettingsTab(tab)
              setNotice(null)
            }}
            notice={notice}
            onDismissNotice={() => setNotice(null)}
            onSetPromptPay={(id) => keep(repository.setPromptPayId(id))}
            quarantineCount={quarantine.length}
            onExportRaw={exportRaw}
            onExport={exportBackup}
            persisted={persisted}
            onImport={(text) => {
              const result = repository.importBackup(text)
              if (result.ok) onRestored(result.data)
              return result
            }}
            editing={editing}
            needsDiscard={(billId) => needsDiscard(workspace, billId)}
            onEdit={(bill) => {
              setWorkspace(startEdit(workspace, bill, newId('i')))
              show('bill')
            }}
            onDelete={(bill) => {
              const result = keep(repository.deleteEntry(bill.id))
              if (!result.ok) return false
              setWorkspace(afterDelete(workspace, bill.id))
              setNotice(t.app.deletedBill(bill.title || t.untitled))
              // The row is gone: send focus somewhere that still exists.
              focusAfterRender('tab-history')
              return true
            }}
            onGoToBill={() => show('bill')}
          />
        </div>
      </main>
      <BottomNav view={view} onChange={show} />
    </div>
  )
}

/**
 * After an import the whole app starts over on the file's data: nothing on
 * screen (a half-typed bill, an open person) can point at what was replaced.
 */
function Restorable({ initial }: { initial: Extract<typeof boot, { status: 'ok' }> }) {
  const [restored, setRestored] = useState<{ data: AppData; count: number } | null>(null)
  return (
    <Ready
      key={restored?.count ?? 0}
      initial={restored ? { ...initial, data: restored.data, quarantine: [] } : initial}
      start={restored ? { tab: 'data', notice: msg().backup.imported } : undefined}
      onRestored={(data) => setRestored({ data, count: (restored?.count ?? 0) + 1 })}
    />
  )
}

export default function App() {
  if (boot.status !== 'ok') {
    return <RecoveryScreen reason={boot.status} onExport={exportRaw} onReset={reset} />
  }
  return (
    <ErrorBoundary fallback={<RecoveryScreen reason="crash" onExport={exportRaw} onReset={reset} />}>
      <Restorable initial={boot} />
    </ErrorBoundary>
  )
}
