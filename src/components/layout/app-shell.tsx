"use client";

import { BottomNav } from "./bottom-nav";
import { RecurringAutoApply } from "./recurring-auto-apply";
import { ExpenseInputProvider } from "@/contexts/expense-input-context";

type AppShellProps = {
  children: React.ReactNode;
};

export function AppShell({ children }: AppShellProps) {
  return (
    <ExpenseInputProvider>
      <div className="mx-auto flex h-dvh max-h-dvh w-full max-w-lg flex-col overflow-hidden bg-white text-slate-900">
        <RecurringAutoApply />
        <main className="pt-safe min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain px-4 pb-4 [-webkit-overflow-scrolling:touch]">
          {children}
        </main>
        <BottomNav />
      </div>
    </ExpenseInputProvider>
  );
}
