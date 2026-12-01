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
import { PersonChip } from "../../ui/PersonChip";
import { PromptPayQr } from "../../ui/PromptPayQr";
import { copyText } from "../../ui/clipboard";
import { focusAfterRender } from "../../ui/focus";
import { formatThaiDate } from "../../ui/format";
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
      name: person.name,
      amount: net,
      lines: openEntries(data.entries, "me", person.id),
      promptPayId: data.settings.myPromptPayId,
      formatDate: formatThaiDate,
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
        ยอดค้าง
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
              ? "ตอนนี้"
              : owedToMe
                ? `${person.name} ติดเรา`
                : `เราติด ${person.name}`}
          </p>
          {net === 0 ? (
            <p className="settle flex items-center gap-2 text-xl font-medium text-paid">
              <Check aria-hidden size={22} />
              เคลียร์แล้ว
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
          ใส่เลขพร้อมเพย์แล้วจะมี QR ให้สแกนตรงนี้{" "}
          <button type="button" className="underline" onClick={onGoToSettings}>
            ไปตั้งค่า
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
            {owedToMe ? "จ่ายแล้ว" : "เราจ่ายแล้ว"}
          </button>
        )}
        {net !== 0 && (
          <button type="button" className="btn" onClick={onRepay}>
            <HandCoins aria-hidden size={18} />
            บันทึกคืนเงิน
          </button>
        )}
        {owedToMe && (
          <button type="button" className="btn" onClick={copyReminder}>
            {copied === "yes" ? (
              <Check aria-hidden size={18} />
            ) : (
              <Copy aria-hidden size={18} />
            )}
            {copied === "yes" ? "คัดลอกแล้ว" : "คัดลอกข้อความทวง"}
          </button>
        )}
        <button type="button" className="btn" onClick={onLoan}>
          <Plus aria-hidden size={18} />
          บันทึกยืมเงิน
        </button>
      </div>
      <p className="sr-only" role="status">
        {copied === "yes"
          ? "คัดลอกข้อความทวงแล้ว"
          : copied === "no"
            ? "คัดลอกไม่ได้"
            : ""}
      </p>
      {copied === "no" && (
        <p className="attention mt-2 text-sm" aria-hidden>
          <TriangleAlert size={16} />
          <span>คัดลอกไม่ได้ ลองใหม่อีกที</span>
        </p>
      )}

      {showGroups && (
        <>
          <h2 className="section mt-6 text-lg font-medium">แยกตามกลุ่ม</h2>
          <ul>
            {byGroup.map(({ group, net: groupNet }) => (
              <li
                key={group?.id ?? "none"}
                className="flex items-center gap-3 border-b border-line py-2"
              >
                <span className="min-w-0 flex-1 wrap-anywhere">
                  {group ? group.name || "กลุ่มไม่มีชื่อ" : "ไม่มีกลุ่ม"}
                </span>
                <span className="flex-none text-right">
                  <span className="mr-1.5 text-sm font-medium">
                    {groupNet > 0 ? "ติดเรา" : "เราติด"}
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

      <h2 className="section mt-6 text-lg font-medium">รายการ</h2>
      {rows.length === 0 ? (
        <p className="py-3">ยังไม่มีรายการระหว่างเรากับ {person.name}</p>
      ) : (
        <>
          <p className="text-sm">+ คือ {person.name} ติดเรา เพิ่ม, − คือลด</p>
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
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bills are fixed or deleted from their receipt in ตั้งค่า.
  const deletable = entry.kind !== "bill";

  return (
    <li className="border-b border-line py-2">
      <div className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block font-medium wrap-anywhere">{label}</span>
          <span className="block text-sm">{formatThaiDate(entry.date)}</span>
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
            aria-label={`ลบ ${label}`}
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
            ลบ “{label}”{" "}
            <span className="money">{formatBaht(Math.abs(change))}</span>?
            ยอดค้างจะเปลี่ยน ลบแล้วกู้คืนไม่ได้
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="btn"
              onClick={() => {
                if (!onDelete(entry)) setFailed(true);
              }}
            >
              ลบ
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
              ยกเลิก
            </button>
          </div>
          {failed && (
            <p className="attention mt-2 text-sm" role="alert">
              <TriangleAlert aria-hidden size={16} />
              <span>ลบไม่ได้ ลองใหม่อีกที</span>
            </p>
          )}
        </div>
      )}
    </li>
  );
}
