"use client";

import { useEffect, useRef } from "react";
import { useExpenseInput } from "@/contexts/expense-input-context";
import { applyDueRecurringExpenses } from "@/lib/recurring-expenses";

/** アプリ起動後に到来済み固定費を遅延で自動計上（初回表示を妨げない） */
export function RecurringAutoApply() {
  const { notifyExpenseSaved } = useExpenseInput();
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;

    const run = () => {
      applyDueRecurringExpenses()
        .then((result) => {
          if (result.createdCount > 0) notifyExpenseSaved();
        })
        .catch(() => {
          /* 起動時は黙って失敗（画面側で再試行可能） */
        });
    };

    let idleId: number | undefined;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(run, { timeout: 3500 });
    } else {
      timeoutId = setTimeout(run, 1200);
    }

    return () => {
      if (idleId != null && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId != null) clearTimeout(timeoutId);
    };
  }, [notifyExpenseSaved]);

  return null;
}
