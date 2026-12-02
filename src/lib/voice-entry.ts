import {
  GEMINI_MODELS,
  MAX_RETRIES,
  RETRY_BASE_MS,
  ReceiptScanError,
  buildScanError,
  extractJson,
  isRetryableStatus,
  sleep,
} from "@/lib/receipt-scan";
import { shiftDateString } from "@/lib/format";
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  normalizePaymentMethod,
  type PaymentMethod,
  type TransactionType,
} from "@/types/expense";

// 「昨日ローソンでおにぎり150円とお茶130円、PayPay」のような一言を、
// Gemini で取引の一覧に分ける。保存は画面側で、確認してから行う。

export type VoiceEntryItem = {
  itemName: string;
  amount: number;
  category: string;
  type: TransactionType;
  /** YYYY-MM-DD */
  date: string;
  /** 話の中に支払方法が出てこなければ undefined */
  paymentMethod?: PaymentMethod;
};

const MAX_TEXT = 1000;
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

function weekdayOf(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

function isDateString(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function buildPrompt(text: string, today: string) {
  return `あなたは日本の家計簿アプリの入力係です。
話し言葉やメモ書きから、支出・収入の取引を取り出して JSON だけで返してください。

今日は ${today}（${weekdayOf(today)}曜日）です。

ルール:
- 1つの商品・サービスごとに items の1件にする（「おにぎり150円とお茶130円」なら2件）
- 金額が1つしか言われていなければ1件にまとめ、品名は店名か内容にする（例:「スーパー」「飲み会」）
- amount は日本円の整数。「2千円」→2000、「1万5千」→15000、「20万」→200000
- 金額がわからないものは items に入れない
- type は支出なら "expense"、給料・お小遣い・売上などもらったお金なら "income"
- category は支出なら次から1つ: ${EXPENSE_CATEGORIES.join("、")}
- category は収入なら次から1つ: ${INCOME_CATEGORIES.join("、")}
- date は YYYY-MM-DD。「昨日」「おととい」「先週の金曜」「3日」などは今日をもとに計算する。言われていなければ今日
- paymentMethod は "cash"（現金）/"card"（カード、クレカ）/"paypay"（PayPay）のどれか。言われていなければ null
- 音声入力の聞き間違い（「ペイペイ」「ぺいぺい」など）はそれらしく直す

入力:
"""
${text}
"""

JSON形式（この形式のみ）:
{"items":[{"itemName":string,"amount":number,"category":string,"type":"expense"|"income","date":string,"paymentMethod":"cash"|"card"|"paypay"|null}]}`;
}

function normalizeItems(data: unknown, today: string): VoiceEntryItem[] {
  const record = (data ?? {}) as Record<string, unknown>;
  const rows = Array.isArray(record.items) ? record.items : [];
  const expenseSet = new Set<string>(EXPENSE_CATEGORIES);
  const incomeSet = new Set<string>(INCOME_CATEGORIES);
  // 1年より前や未来の日付は聞き間違いとみなして今日にする
  const oldest = shiftDateString(today, -366);

  const items: VoiceEntryItem[] = [];
  for (const entry of rows) {
    if (!entry || typeof entry !== "object") continue;
    const row = entry as Record<string, unknown>;
    const itemName = String(row.itemName ?? "").trim().slice(0, 40);
    const amount = Math.round(Number(row.amount));
    if (!itemName || !Number.isFinite(amount) || amount <= 0) continue;

    const type: TransactionType = row.type === "income" ? "income" : "expense";
    const rawCategory = String(row.category ?? "").trim();
    const category =
      type === "income"
        ? incomeSet.has(rawCategory)
          ? rawCategory
          : "その他"
        : expenseSet.has(rawCategory)
          ? rawCategory
          : "その他";
    const date =
      isDateString(row.date) && row.date >= oldest && row.date <= today ? row.date : today;

    items.push({
      itemName,
      amount,
      category,
      type,
      date,
      paymentMethod: type === "expense" ? normalizePaymentMethod(row.paymentMethod) : undefined,
    });
  }
  return items.slice(0, 30);
}

/** 話した内容（文章）を取引の一覧にする */
export async function parseVoiceEntry(text: string, today: string): Promise<VoiceEntryItem[]> {
  const apiKey = process.env.NEXT_PUBLIC_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ReceiptScanError("音声入力用の API キーが未設定です。", { reason: "MISSING_API_KEY" });
  }
  const trimmed = text.trim().slice(0, MAX_TEXT);
  if (!trimmed) {
    throw new ReceiptScanError("話した内容が空です。", { reason: "EMPTY_TEXT" });
  }

  const prompt = buildPrompt(trimmed, today);
  let lastError = new ReceiptScanError("読み取りに失敗しました", { reason: "UNKNOWN" });

  for (const model of GEMINI_MODELS) {
    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      let response: Response;
      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
            }),
          },
        );
      } catch {
        throw new ReceiptScanError("通信できませんでした。電波のよい場所で試してください。", {
          reason: "NETWORK",
        });
      }

      if (isRetryableStatus(response.status) && attempt < MAX_RETRIES - 1) {
        await sleep(RETRY_BASE_MS * (attempt + 1));
        continue;
      }

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        lastError = buildScanError(response.status, response.statusText, detail, model);
        if (isRetryableStatus(response.status) || response.status === 404) {
          break; // 次のモデルを試す
        }
        throw lastError;
      }

      const payload = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const raw = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      let parsed: unknown;
      try {
        parsed = extractJson(raw);
      } catch {
        lastError = new ReceiptScanError("読み取り結果を解釈できませんでした。もう一度お試しください。", {
          model,
          reason: "INVALID_JSON",
        });
        break;
      }

      const items = normalizeItems(parsed, today);
      if (items.length === 0) {
        throw new ReceiptScanError(
          "金額が見つかりませんでした。「何に・いくら」が入るように話してください（例: コンビニ 500円）。",
          { model, reason: "NO_ITEMS" },
        );
      }
      return items;
    }
  }

  throw lastError;
}
