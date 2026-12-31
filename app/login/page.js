"use client";

import { useFormState, useFormStatus } from "react-dom";
import { sendMagicLink } from "./actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-[13px] font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {pending ? "발송 중..." : "로그인 링크 받기"}
    </button>
  );
}

export default function LoginPage() {
  const [state, formAction] = useFormState(sendMagicLink, { status: "idle", message: "" });

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-[420px] rounded-2xl bg-white p-9 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-900">
          <svg viewBox="0 0 24 24" fill="none" className="h-7 w-7 text-white">
            <path
              d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="1.8" />
            <path
              d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <h1 className="mt-4 text-[20px] font-bold tracking-tight text-gray-900">채용 대시보드</h1>
        <p className="mt-1.5 text-[13px] text-gray-500">사내 이메일로 로그인하세요</p>

        <form action={formAction} className="mt-6 flex flex-col gap-2.5">
          <div className="relative">
            <svg viewBox="0 0 24 24" fill="none" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400">
              <path
                d="M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <path d="m4 6.5 8 6 8-6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <input
              type="email"
              name="email"
              placeholder="name@example.com"
              required
              className="w-full rounded-lg border border-gray-200 py-2.5 pl-9 pr-3 text-[13px] text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <SubmitButton />
        </form>

        {state.message ? (
          <p className={`mt-3 text-[12.5px] ${state.status === "error" ? "text-red-600" : "text-emerald-600"}`}>
            {state.message}
          </p>
        ) : (
          <p className="mt-3 text-[12px] text-gray-400">허용된 계정만 접근할 수 있습니다.</p>
        )}
      </div>
    </div>
  );
}
