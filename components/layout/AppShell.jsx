"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { IS_DEMO } from "@/lib/demo/mode";
import { NAV_ITEMS, PEOPLE_DASHBOARD_URL } from "./nav-config";

export function AppShell({ children }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-6 py-3">
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-[13px] font-bold text-white">
                R
              </span>
              <span className="text-[15px] font-bold text-gray-900">채용 대시보드</span>
            </Link>
            <nav className="flex flex-wrap items-center gap-1" aria-label="주요 탭">
              {NAV_ITEMS.map((item, i) => {
                if (item.type === "divider") {
                  return <span key={`divider-${i}`} aria-hidden="true" className="mx-1.5 h-5 w-px bg-gray-200" />;
                }
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={clsx(
                      "rounded-lg px-3 py-2 text-[13px] font-semibold transition",
                      active ? "bg-slate-900 text-white" : "text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PEOPLE_DASHBOARD_URL ? (
              <a
                href={PEOPLE_DASHBOARD_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-[12.5px] font-semibold text-white transition hover:bg-slate-800"
              >
                인사 대시보드 열기
                <svg viewBox="0 0 24 24" fill="none" className="h-3.5 w-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M15 3h6v6" />
                  <path d="M10 14 21 3" />
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                </svg>
              </a>
            ) : null}
            {IS_DEMO ? null : (
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12px] font-semibold text-gray-500 hover:bg-gray-50"
                >
                  로그아웃
                </button>
              </form>
            )}
          </div>
        </div>
      </header>
      {IS_DEMO ? (
        <p className="border-b border-blue-100 bg-blue-50 px-6 py-2 text-center text-[12.5px] font-medium text-blue-800">
          데모 화면입니다 — 이름·연봉·비용은 모두 가상 데이터이고, 저장은 되지 않습니다.
        </p>
      ) : null}
      <main className="mx-auto max-w-[1280px] px-6 py-8">
        <div className="flex flex-col gap-5">{children}</div>
      </main>
    </div>
  );
}
