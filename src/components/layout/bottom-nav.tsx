"use client";

import {
  CalendarDays,
  ChartPie,
  Ellipsis,
  Pencil,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/input",
    label: "入力",
    icon: Pencil,
    match: (p: string) => p === "/input" || p.startsWith("/input/"),
  },
  {
    href: "/calendar",
    label: "カレンダー",
    icon: CalendarDays,
    match: (p: string) =>
      p === "/calendar" ||
      p.startsWith("/calendar/") ||
      p === "/history" ||
      p.startsWith("/history/"),
  },
  {
    href: "/report",
    label: "レポート",
    icon: ChartPie,
    match: (p: string) =>
      p === "/report" ||
      p.startsWith("/report/") ||
      p === "/analytics" ||
      p.startsWith("/analytics/"),
  },
  {
    href: "/budget",
    label: "予算",
    icon: Wallet,
    match: (p: string) => p === "/budget" || p.startsWith("/budget/"),
  },
  {
    href: "/menu",
    label: "メニュー",
    icon: Ellipsis,
    match: (p: string) =>
      p === "/menu" ||
      p.startsWith("/menu/") ||
      p === "/search" ||
      p.startsWith("/search/"),
  },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="nav-safe shrink-0 border-t border-slate-200 bg-white"
      aria-label="メインナビゲーション"
    >
      <div className="mx-auto grid h-[3.25rem] max-w-lg grid-cols-5">
        {TABS.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <Link
              key={href}
              href={href}
              className={`flex h-full min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[10px] font-medium leading-none transition-colors ${
                active ? "text-teal-700" : "text-slate-500"
              }`}
            >
              <Icon
                className="h-5 w-5 shrink-0"
                strokeWidth={active ? 2.5 : 2}
                aria-hidden
              />
              <span className="max-w-full whitespace-nowrap text-center tracking-tight">
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
