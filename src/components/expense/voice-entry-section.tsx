"use client";

import { Check, Loader2, Mic, X } from "lucide-react";
import { useId, useState } from "react";
import { PaymentMethodPicker } from "@/components/expense/payment-method-picker";
import { fetchExpenseSuggestions } from "@/lib/expense-suggestions";
import { getLocalTodayString } from "@/lib/format";
import {
  enrichReceiptItemsWithHistory,
  getLastPaymentMethod,
  rememberLastPaymentMethod,
} from "@/lib/receipt-enrich";
import { isReceiptScanConfigured, isReceiptScanError } from "@/lib/receipt-scan";
import { parseVoiceEntry, type VoiceEntryItem } from "@/lib/voice-entry";
import {
  getPaymentMethodLabel,
  normalizePaymentMethod,
  type PaymentMethod,
} from "@/types/expense";

// レシートがないとき用。iPhone のキーボードのマイクで話した文章を、
// Gemini が「品名・金額・カテゴリ・日付・支払方法」に分ける。

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function shortDate(date: string, today: string) {
  if (date === today) return "今日";
  const [y, m, d] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(y, m - 1, d).getDay()];
  return `${m}/${d}(${weekday})`;
}

type VoiceEntrySectionProps = {
  /** チェックした取引を保存する（支払方法は決まった状態で渡す） */
  onSaveItems: (items: VoiceEntryItem[]) => Promise<void>;
  disabled?: boolean;
};

export function VoiceEntrySection({ onSaveItems, disabled = false }: VoiceEntrySectionProps) {
  const textId = useId();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<VoiceEntryItem[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [fallbackMethod, setFallbackMethod] = useState<PaymentMethod>(
    () => normalizePaymentMethod(getLastPaymentMethod()) ?? "cash",
  );
  const configured = isReceiptScanConfigured();
  const today = getLocalTodayString();

  const reset = () => {
    setItems(null);
    setSelected(new Set());
    setError(null);
  };

  const handleRead = async () => {
    setReading(true);
    setError(null);
    setJustSaved(false);
    try {
      const parsed = await parseVoiceEntry(text, today);
      // 過去に同じ品名があれば、そのときのカテゴリに合わせる（支出だけ）
      const suggestions = await fetchExpenseSuggestions("expense").catch(() => []);
      const enrichedExpenses = enrichReceiptItemsWithHistory(
        parsed.filter((item) => item.type === "expense"),
        suggestions,
      );
      let expenseIndex = 0;
      const merged = parsed.map((item) =>
        item.type === "expense" ? { ...item, category: enrichedExpenses[expenseIndex++].category } : item,
      );
      setItems(merged);
      setSelected(new Set(merged.map((_, index) => index)));
    } catch (err) {
      setError(
        isReceiptScanError(err) || err instanceof Error ? err.message : "読み取りに失敗しました",
      );
    } finally {
      setReading(false);
    }
  };

  const toggle = (index: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const chosen = items?.filter((_, index) => selected.has(index)) ?? [];
  const needsMethod = chosen.some((item) => item.type === "expense" && !item.paymentMethod);
  const total = chosen.reduce((sum, item) => sum + (item.type === "income" ? 0 : item.amount), 0);

  const handleSave = async () => {
    if (chosen.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      rememberLastPaymentMethod(fallbackMethod);
      await onSaveItems(
        chosen.map((item) => ({
          ...item,
          paymentMethod:
            item.type === "expense" ? (item.paymentMethod ?? fallbackMethod) : undefined,
        })),
      );
      setText("");
      reset();
      setJustSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setJustSaved(false);
        }}
        disabled={!configured || disabled}
        className="flex w-full items-center gap-3 rounded-xl border border-teal-200 bg-white p-3 text-left shadow-sm transition active:bg-teal-50 disabled:opacity-60"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white">
          <Mic className="h-5 w-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-slate-900">話して入力</span>
          <span className="block text-xs leading-relaxed text-slate-500">
            {justSaved
              ? "保存しました。続けて話して入力できます"
              : "レシートがないときに。「昨日コンビニで500円」のように話すだけ"}
          </span>
        </span>
      </button>
    );
  }

  return (
    <section
      className="rounded-xl border border-teal-200 bg-teal-50/60 p-3"
      aria-busy={reading || saving}
    >
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={textId} className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Mic className="h-4 w-4 text-teal-700" aria-hidden />
          話して入力
        </label>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            reset();
          }}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 active:bg-white"
          aria-label="話して入力を閉じる"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {!items ? (
        <>
          <p className="mt-1 text-xs leading-relaxed text-teal-900/80">
            キーボードの <Mic className="inline h-3.5 w-3.5 align-[-2px]" aria-label="マイク" /> を押して話してください。文字で書いても大丈夫です。
          </p>
          <textarea
            id={textId}
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            autoFocus
            enterKeyHint="done"
            placeholder="例: 昨日ローソンでおにぎり150円とお茶130円、PayPayで"
            className="mt-2 w-full resize-none rounded-xl border border-teal-200 bg-white px-3 py-2.5 text-base leading-relaxed outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
          />
          <button
            type="button"
            onClick={handleRead}
            disabled={reading || disabled || !text.trim()}
            className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-semibold text-white disabled:opacity-60"
          >
            {reading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                読み取り中…
              </>
            ) : (
              "読み取る"
            )}
          </button>
        </>
      ) : (
        <div className="mt-2 space-y-2 rounded-xl border border-teal-200 bg-white p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">{items.length}件を読み取りました</p>
            <button type="button" onClick={reset} className="shrink-0 text-xs text-slate-500 underline">
              話し直す
            </button>
          </div>

          <ul className="space-y-1">
            {items.map((item, index) => (
              <li key={`${item.itemName}-${index}`}>
                <button
                  type="button"
                  onClick={() => toggle(index)}
                  aria-pressed={selected.has(index)}
                  className="flex w-full items-center gap-2.5 rounded-lg border border-slate-100 p-2.5 text-left"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      selected.has(index)
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-300 bg-white"
                    }`}
                    aria-hidden
                  >
                    {selected.has(index) && <Check className="h-3 w-3" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">{item.itemName}</span>
                      <span
                        className={`shrink-0 text-sm font-semibold tabular-nums ${
                          item.type === "income" ? "text-sky-600" : "text-slate-900"
                        }`}
                      >
                        {item.type === "income" ? "+" : ""}¥{item.amount.toLocaleString()}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-xs text-slate-500">
                      {shortDate(item.date, today)} · {item.type === "income" ? "収入" : item.category}
                      {item.type === "income" ? ` · ${item.category}` : ""}
                      {item.paymentMethod ? ` · ${getPaymentMethodLabel(item.paymentMethod)}` : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>

          {needsMethod && (
            <div className="rounded-xl bg-slate-50 p-2.5">
              <p className="mb-2 text-xs font-medium text-slate-600">
                支払方法が話に出てこなかったもの
              </p>
              <PaymentMethodPicker value={fallbackMethod} onChange={setFallbackMethod} />
            </div>
          )}

          <p className="text-xs text-slate-500">違っていたら、話し直すか、保存したあと履歴から直せます。</p>

          <button
            type="button"
            onClick={handleSave}
            disabled={disabled || saving || chosen.length === 0}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-600 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                保存中…
              </>
            ) : total > 0 ? (
              `選択した${chosen.length}件を保存（支出 ¥${total.toLocaleString()}）`
            ) : (
              `選択した${chosen.length}件を保存`
            )}
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
