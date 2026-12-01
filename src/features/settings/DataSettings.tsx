import { Download, TriangleAlert, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { daysSinceBackup } from '../../domain/backup'
import { toLocalDate } from '../../domain/date'
import { readBackup, countData, type BackupCounts, type BackupRead } from '../../storage/backup'
import { describeQuarantinedOn } from '../../storage/messages'
import type { AppData } from '../../storage/parse'
import type { ImportResult } from '../../storage/repository'
import { Sheet } from '../../ui/Sheet'
import { closeSheet } from '../../ui/closeSheet'
import { formatDate } from '../../ui/format'
import { useT } from '../../i18n'

export type ExportOutcome = { ok: true; recorded: boolean; fileName: string } | { ok: false }

export interface DataActions {
  /** Makes and downloads the backup file, and records the time. */
  onExport: () => ExportOutcome
  onImport: (text: string) => ImportResult
  /** The browser promised to keep the data (`navigator.storage.persist()`), or null if unknown. */
  persisted: boolean | null
}

type Message = { kind: 'ok' | 'warn'; text: string } | null

/** ข้อมูล: save everything to a file, or replace everything from one. */
export function DataSettings({
  data,
  quarantineCount,
  onExport,
  onImport,
  persisted,
  onExportRaw,
}: { data: AppData; quarantineCount: number; onExportRaw: () => void } & DataActions) {
  const t = useT()
  const [message, setMessage] = useState<Message>(null)
  const [pending, setPending] = useState<{ text: string; read: BackupRead } | null>(null)
  const picker = useRef<HTMLInputElement>(null)

  const [now] = useState(() => Date.now())
  const days = daysSinceBackup(data.settings, now)

  function exportNow(): Message {
    const result = onExport()
    if (!result.ok) return { kind: 'warn', text: t.backup.exportFailed }
    const file = result.fileName
    return result.recorded
      ? { kind: 'ok', text: t.backup.exported(file) }
      : { kind: 'warn', text: t.backup.exportedNoTime(file) }
  }

  async function choose(file: File | undefined) {
    if (!file) return
    setMessage(null)
    try {
      const text = await file.text()
      setPending({ text, read: readBackup(text) })
    } catch {
      setMessage({ kind: 'warn', text: t.backup.readFailed })
    }
  }

  return (
    <div className="space-y-8">
      <section className="space-y-2" aria-labelledby="backup-heading">
        <h2 id="backup-heading" className="font-medium">
          {t.backup.heading}
        </h2>
        <p className="text-sm text-pretty">{t.backup.hint}</p>
        <p className="font-medium">{days === null ? t.backup.never : t.backup.last(days)}</p>
        {persisted === false && (
          <p className="attention text-sm">
            <TriangleAlert aria-hidden size={16} />
            <span>{t.backup.notPersistent}</span>
          </p>
        )}
        <button type="button" className="btn btn-primary" onClick={() => setMessage(exportNow())}>
          <Download aria-hidden size={18} />
          {t.backup.export}
        </button>
        <Status message={message} />
      </section>

      <section className="space-y-2" aria-labelledby="import-heading">
        <h2 id="import-heading" className="font-medium">
          {t.backup.importHeading}
        </h2>
        <p className="text-sm text-pretty">{t.backup.importHint}</p>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            void choose(event.target.files?.[0])
            // The same file can be chosen again afterwards.
            event.target.value = ''
          }}
        />
        <button type="button" className="btn" onClick={() => picker.current?.click()}>
          <Upload aria-hidden size={18} />
          {t.backup.chooseFile}
        </button>
      </section>

      {pending && (
        <ImportSheet
          data={data}
          read={pending.read}
          quarantineCount={quarantineCount}
          onExportCurrent={exportNow}
          onExportRaw={onExportRaw}
          onReplace={() => onImport(pending.text)}
          onClose={() => setPending(null)}
        />
      )}
    </div>
  )
}

function Status({ message }: { message: Message }) {
  return (
    <p className={`text-sm wrap-anywhere ${message?.kind === 'warn' ? 'attention' : ''}`} role="status">
      {message && message.kind === 'warn' && <TriangleAlert aria-hidden size={16} />}
      <span>{message?.text ?? ''}</span>
    </p>
  )
}

const COUNT_ROWS = ['bills', 'moneyMoves', 'people', 'groups'] as const satisfies readonly (keyof BackupCounts)[]

function ImportSheet({
  data,
  read,
  quarantineCount,
  onExportCurrent,
  onExportRaw,
  onReplace,
  onClose,
}: {
  data: AppData
  read: BackupRead
  quarantineCount: number
  onExportCurrent: () => Message
  onExportRaw: () => void
  onReplace: () => ImportResult
  onClose: () => void
}) {
  const t = useT()
  const [message, setMessage] = useState<Message>(null)

  function replace(event: { currentTarget: HTMLElement }) {
    const result = onReplace()
    // On success the app starts over with the file's data and this sheet goes with it.
    if (!result.ok) {
      setMessage({ kind: 'warn', text: result.reason === 'write-failed' ? t.backup.writeFailed : refusal(result) })
      return
    }
    closeSheet(event)
  }

  function refusal(result: Exclude<BackupRead, { ok: true }>): string {
    switch (result.reason) {
      case 'too-large':
        return t.backup.refused.tooLarge
      case 'not-json':
        return t.backup.refused.notJson
      case 'newer-version':
        return t.backup.refused.newer
      case 'has-problems':
        return t.backup.refused.problems(result.problems.length)
      default:
        return t.backup.refused.notBackup
    }
  }

  if (!read.ok) {
    const problems = read.reason === 'has-problems' ? read.problems : []
    return (
      <Sheet title={t.backup.refusedTitle} titleId="import-title" onClose={onClose}>
        <p className="attention mt-2">
          <TriangleAlert aria-hidden size={18} />
          <span>{refusal(read)}</span>
        </p>
        {problems.length > 0 && (
          <ul className="mt-2 list-disc space-y-1 pl-6 text-sm wrap-anywhere">
            {problems.slice(0, 5).map((record, index) => (
              <li key={index}>{describeQuarantinedOn(record, formatDate)}</li>
            ))}
            {problems.length > 5 && <li>… +{problems.length - 5}</li>}
          </ul>
        )}
        <button type="button" className="btn mt-4" onClick={closeSheet}>
          {t.close}
        </button>
      </Sheet>
    )
  }

  const here = countData(data)
  const exportedOn = read.exportedAt ? toLocalDate(new Date(read.exportedAt)) : null
  const label = { bills: t.backup.bills, moneyMoves: t.backup.moneyMoves, people: t.backup.people, groups: t.backup.groups }
  return (
    <Sheet title={t.backup.sheetTitle} titleId="import-title" onClose={onClose}>
      <p className="mt-1 text-sm">
        {exportedOn && !Number.isNaN(new Date(read.exportedAt!).getTime())
          ? t.backup.madeAt(formatDate(exportedOn))
          : t.backup.noDate}
      </p>

      <table className="mt-3 w-full text-left">
        <thead>
          <tr className="border-b border-line text-sm">
            <th scope="col" className="py-1 font-medium">
              <span className="sr-only">{t.backup.sheetTitle}</span>
            </th>
            <th scope="col" className="py-1 pl-4 text-right font-medium">
              {t.backup.inFile}
            </th>
            <th scope="col" className="py-1 pl-4 text-right font-medium">
              {t.backup.onDevice}
            </th>
          </tr>
        </thead>
        <tbody>
          {COUNT_ROWS.map((key) => (
            <tr key={key} className="border-b border-line">
              <th scope="row" className="py-1.5 font-normal">
                {label[key]}
              </th>
              <td className="money py-1.5 pl-4 text-right font-medium">{read.counts[key]}</td>
              <td className="money py-1.5 pl-4 text-right">{here[key]}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="attention mt-3">
        <TriangleAlert aria-hidden size={18} />
        <span>{t.backup.replaceWarn}</span>
      </p>
      {quarantineCount > 0 && (
        <p className="attention mt-2 text-sm">
          <TriangleAlert aria-hidden size={16} />
          <span>{t.backup.setAsideWarn(quarantineCount)}</span>
          <button type="button" className="ml-2 min-h-11 underline" onClick={onExportRaw}>
            {t.quarantine.exportRaw}
          </button>
        </p>
      )}

      <button type="button" className="btn btn-quiet mt-2 px-0" onClick={() => setMessage(onExportCurrent())}>
        <Download aria-hidden size={18} />
        {t.backup.exportFirst}
      </button>
      <Status message={message} />

      <div className="mt-3 flex gap-2">
        <button type="button" className="btn flex-1" onClick={replace}>
          {t.backup.replace}
        </button>
        {/* The safe choice gets focus. */}
        <button type="button" className="btn btn-primary" autoFocus onClick={closeSheet}>
          {t.cancel}
        </button>
      </div>
    </Sheet>
  )
}
