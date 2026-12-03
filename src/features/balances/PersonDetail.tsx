import {
  ArrowLeft,
  Check,
  Copy,
  HandCoins,
  Plus,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import { formatBaht } from "../../domain/money";
import { openEntries, reminderText } from "../../domain/reminder";
import type { Entry, Person } from "../../domain/types";
import { personName, useT } from "../../i18n";
import { PersonChip } from "../../ui/PersonChip";
import { PromptPayQr } from "../../ui/PromptPayQr";
import { copyText } from "../../ui/clipboard";
import { focusAfterRender } from "../../ui/focus";
import { formatDate } from "../../ui/format";
import { useExit } from "../../ui/useExit";
import type { AppData } from "../../storage/parse";
import { entryLabel, personEntries } from "./balances";
import { personGroupRows } from "../groups/groups";

interface Props {
  data: AppData;
  person: Person;
  /** Positive: they owe me. Negative: I owe them. 0: settled. */
  net: number;
  onClose: () => void;
  onMarkPaid: () => void;
  onRepay: () => void;
  onGoToSettings: () => void;
  onLoan: () => void;
  /** Returns false when it could not be deleted. */
  onDeleteEntry: (entry: Entry) => boolean;
}

export function PersonDetail({
  data,
  person,
  net,
  onClose,
  onMarkPaid,
  onRepay,
  onGoToSettings,
  onLoan,
  onDeleteEntry,
}: Props) {
  const t = useT();
  const { leaving, leave } = useExit(onClose);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const owedToMe = net > 0;
  const promptPayId = data.settings.myPromptPayId;
  const rows = personEntries(data.entries, "me", person.id);
  const byGroup = personGroupRows(data.entries, data.groups, "me", person.id);
  // Only worth a section when some of it sits in a group.
  const showGroups = byGroup.some((r) => r.group !== null);

  async function copyReminder() {
    const text = reminderText({
      name: personName(person),
      amount: net,
      lines: openEntries(data.entries, "me", person.id),
      promptPayId: data.settings.myPromptPayId,
      formatDate: formatDate,
    });
    setCopied((await copyText(text)) ? "yes" : "no");
    window.setTimeout(() => setCopied(null), 2000);
  }

  return (
    <section
      className={`mx-auto w-full max-w-xl pb-6 ${leaving ? "page-out" : "page-in"}`}
      aria-labelledby="person-title"
    >
      <button type="button" className="btn btn-quiet -ml-3" onClick={leave}>
        <ArrowLeft aria-hidden size={18} />
        {t.person.back}
      </button>

      <h1
        id="person-title"
        className="mt-1 flex flex-wrap items-center gap-2 text-lg font-medium"
      >
        <PersonChip person={person} />
      </h1>

      <div className="mt-3 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm">
            {net === 0
              ? t.person.now
              : owedToMe
                ? t.person.owesMeLine(personName(person))
                : t.person.iOweLine(personName(person))}
          </p>
          {net === 0 ? (
            <p className="settle flex items-center gap-2 text-xl font-medium text-paid">
              <Check aria-hidden size={22} />
              {t.cleared}
            </p>
          ) : (
            // Keyed by the value, so a new amount fades in instead of jumping.
            <p
              key={net}
              className="fade-in money text-3xl font-semibold wrap-anywhere text-debt"
            >
              {formatBaht(Math.abs(net))}
            </p>
          )}
        </div>
        {/* The bank app fills in the amount, so the friend only scans and confirms. */}
        {owedToMe && promptPayId && (
          <PromptPayQr promptPayId={promptPayId} amount={net} size={104} />
        )}
      </div>
      {owedToMe && !promptPayId && (
        <p className="mt-2 text-sm">
          {t.person.qrHint}{" "}
          <button type="button" className="inline-flex min-h-11 items-center font-medium underline" onClick={onGoToSettings}>
            {t.person.goSettings}
          </button>
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {net !== 0 && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onMarkPaid}
          >
            <Check aria-hidden size={18} />
            {owedToMe ? t.paid : t.iPaid}
          </button>
        )}
        {net !== 0 && (
          <button type="button" className="btn" onClick={onRepay}>
            <HandCoins aria-hidden size={18} />
            {t.person.repay}
          </button>
        )}
        {owedToMe && (
          <button type="button" className="btn" onClick={copyReminder}>
            {copied === "yes" ? (
              <Check aria-hidden size={18} />
            ) : (
              <Copy aria-hidden size={18} />
            )}
            {copied === "yes" ? t.person.copied : t.person.copyReminder}
          </button>
        )}
        <button type="button" className="btn" onClick={onLoan}>
          <Plus aria-hidden size={18} />
          {t.balances.addLoan}
        </button>
      </div>
      <p className="sr-only" role="status">
        {copied === "yes"
          ? t.person.reminderCopied
          : copied === "no"
            ? t.person.copyFailed
            : ""}
      </p>
      {copied === "no" && (
        <p className="attention mt-2 text-sm" aria-hidden>
          <TriangleAlert size={16} />
          <span>{t.person.copyFailedRetry}</span>
        </p>
      )}

      {showGroups && (
        <>
          <h2 className="section mt-6 text-lg font-medium">{t.person.byGroup}</h2>
          <ul>
            {byGroup.map(({ group, net: groupNet }) => (
              <li
                key={group?.id ?? "none"}
                className="flex items-center gap-3 border-b border-line py-2"
              >
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {group ? group.name || t.untitledGroup : t.noGroup}
                </span>
                <span className="flex-none text-right">
                  <span className="mr-1.5 text-sm font-medium">
                    {groupNet > 0 ? t.owesMe : t.iOwe}
                  </span>
                  <span className="money text-debt">
                    {formatBaht(Math.abs(groupNet))}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h2 className="section mt-6 text-lg font-medium">{t.person.entries}</h2>
      {rows.length === 0 ? (
        <p className="py-3">{t.person.noEntries(personName(person))}</p>
      ) : (
        <>
          <p className="text-sm">{t.person.legend(personName(person))}</p>
          <ul>
            {rows.map(({ entry, change }) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                label={entryLabel(entry, data.entries)}
                change={change}
                onDelete={onDeleteEntry}
              />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function EntryRow({
  entry,
  label,
  change,
  onDelete,
}: {
  entry: Entry;
  label: string;
  change: number;
  onDelete: (entry: Entry) => boolean;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bills are fixed or deleted from their receipt in ตั้งค่า.
  const deletable = entry.kind !== "bill";

  return (
    <li className="border-b border-line py-2">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-anywhere">{label}</span>
          <span className="block text-sm">{formatDate(entry.date)}</span>
        </span>
        <span className="money">
          {change > 0 ? "+" : ""}
          {formatBaht(change)}
        </span>
        {!deletable && <span className="w-11 flex-none" aria-hidden />}
        {deletable && (
          <button
            id={`delete-entry-${entry.id}`}
            type="button"
            className="btn btn-quiet btn-icon"
            aria-label={t.person.deleteAria(label)}
            onClick={() => setAsking(true)}
          >
            <Trash2 aria-hidden size={18} />
          </button>
        )}
      </div>
      {asking && (
        <div
          className="mt-2 rounded-xl border-2 border-gold-text bg-paper p-3"
          role="alert"
        >
          <p className="wrap-anywhere">
            {t.person.deleteAsk(label)}{" "}
            <span className="money">{formatBaht(Math.abs(change))}</span>?{" "}
            {t.person.balancesWillChange} {t.cannotUndo}
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!onDelete(entry)) setFailed(true);
              }}
            >
              {t.delete}
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              autoFocus
              onClick={() => {
                setAsking(false);
                focusAfterRender(`delete-entry-${entry.id}`);
              }}
            >
              {t.cancel}
            </button>
          </div>
          {failed && (
            <p className="attention mt-2 text-sm" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>{t.deleteFailed}</span>
            </p>
          )}
        </div>
      )}
    </li>
  );
}
