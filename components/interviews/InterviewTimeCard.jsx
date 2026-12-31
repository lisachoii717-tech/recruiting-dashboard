"use client";

import { now as currentTime } from "@/lib/demo/mode";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Note } from "@/components/ui/Note";

const PERIOD_OPTIONS = [
  ["year", "올해"],
  ["90", "최근 90일"],
  ["30", "최근 30일"],
  ["all", "전체 기간"],
];

const selectClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500";

function fmtHours(h) {
  const rounded = Math.round(h * 10) / 10;
  return `${rounded.toLocaleString("ko-KR")}시간`;
}

function inPeriod(iso, period) {
  if (period === "all") return true;
  const t = new Date(iso);
  const now = currentTime();
  if (period === "year") return t.getFullYear() === now.getFullYear();
  return now - t <= Number(period) * 86400000;
}

function sumBy(list, keyOf) {
  const map = new Map();
  list.forEach((item) => {
    keyOf(item).forEach(({ key, hours }) => {
      const row = map.get(key) ?? { key, count: 0, hours: 0 };
      row.count += 1;
      row.hours += hours;
      map.set(key, row);
    });
  });
  return [...map.values()].sort((a, b) => b.hours - a.hours || b.count - a.count);
}

// 구글 "채용" 캘린더의 지난 인터뷰로 포지션별·면접관별 투입시간을 집계합니다.
// 면접관 투입시간 = 인터뷰 시간 × 참석 면접관 수 (회의실·불참 응답자는 제외).
export function InterviewTimeCard({ interviews }) {
  const [period, setPeriod] = useState("year");

  const filtered = useMemo(
    () => (interviews ?? []).filter((iv) => inPeriod(iv.start, period)),
    [interviews, period]
  );

  const totals = useMemo(() => {
    const interviewHours = filtered.reduce((s, iv) => s + iv.hours, 0);
    const personHours = filtered.reduce((s, iv) => s + iv.hours * Math.max(iv.interviewers.length, 1), 0);
    const leaderHours = filtered.reduce((s, iv) => s + iv.hours * iv.interviewers.filter((i) => i.leader).length, 0);
    return { count: filtered.length, interviewHours, personHours, leaderHours };
  }, [filtered]);

  const byRound = useMemo(
    () => sumBy(filtered, (iv) => [{ key: iv.round, hours: iv.hours }]).sort((a, b) => b.count - a.count),
    [filtered]
  );
  const byPosition = useMemo(
    () =>
      sumBy(filtered, (iv) => [{ key: iv.position, hours: iv.hours * Math.max(iv.interviewers.length, 1) }]).map((row) => ({
        ...row,
        interviewHours: filtered.filter((iv) => iv.position === row.key).reduce((s, iv) => s + iv.hours, 0),
      })),
    [filtered]
  );
  const byInterviewer = useMemo(() => {
    const meta = new Map();
    filtered.forEach((iv) => iv.interviewers.forEach((i) => meta.set(i.name, i)));
    return sumBy(filtered, (iv) => iv.interviewers.map((i) => ({ key: i.name, hours: iv.hours }))).map((row) => ({
      ...row,
      dept: meta.get(row.key)?.dept ?? null,
      leader: !!meta.get(row.key)?.leader,
    }));
  }, [filtered]);

  return (
    <Card
      title="인터뷰 투입시간"
      subtitle='구글 "채용" 캘린더의 지난 인터뷰 기준 · 인터뷰 시간 × 참석 면접관 수'
      right={
        <select className={selectClass} value={period} onChange={(e) => setPeriod(e.target.value)}>
          {PERIOD_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      }
    >
      <div id="interview-time" className="scroll-mt-24" />
      {interviews == null ? (
        <EmptyState title="캘린더를 불러오지 못했어요" detail="잠시 후 새로고침해 주세요." />
      ) : filtered.length === 0 ? (
        <EmptyState title="이 기간에 진행한 인터뷰가 없어요" detail="기간을 바꿔보세요." />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-3">
            {[
              ["인터뷰", `${totals.count}건`],
              ["인터뷰 시간", fmtHours(totals.interviewHours)],
              ["면접관 투입시간", fmtHours(totals.personHours)],
              ["리더 투입시간", fmtHours(totals.leaderHours)],
            ].map(([label, value]) => (
              <div key={label} className="flex min-w-[150px] flex-col gap-1 rounded-xl bg-slate-50 px-4 py-3">
                <span className="text-[12px] font-medium text-gray-500">{label}</span>
                <span className="text-[24px] font-bold leading-none tracking-tight tabular-nums text-gray-900">{value}</span>
              </div>
            ))}
          </div>
          <div className="mb-5 flex flex-wrap gap-1.5">
            {byRound.map((r) => (
              <span key={r.key} className="rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11.5px] font-medium text-gray-600">
                {r.key} {r.count}건
              </span>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-[13px] font-semibold text-gray-900">포지션별</p>
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                    <th className="pb-2 pr-3">포지션</th>
                    <th className="pb-2 pr-3 text-right">건수</th>
                    <th className="pb-2 pr-3 text-right">인터뷰 시간</th>
                    <th className="pb-2 text-right">면접관 투입</th>
                  </tr>
                </thead>
                <tbody>
                  {byPosition.map((row) => (
                    <tr key={row.key} className="border-b border-gray-100 last:border-none">
                      <td className="py-2 pr-3 font-medium text-gray-900">{row.key}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-gray-600">{row.count}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-gray-600">{fmtHours(row.interviewHours)}</td>
                      <td className="py-2 text-right tabular-nums font-semibold text-gray-900">{fmtHours(row.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <p className="mb-2 text-[13px] font-semibold text-gray-900">면접관별</p>
              <table className="w-full border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                    <th className="pb-2 pr-3">면접관</th>
                    <th className="pb-2 pr-3">부서</th>
                    <th className="pb-2 pr-3 text-right">참여</th>
                    <th className="pb-2 text-right">투입시간</th>
                  </tr>
                </thead>
                <tbody>
                  {byInterviewer.map((row) => (
                    <tr key={row.key} className="border-b border-gray-100 last:border-none">
                      <td className="py-2 pr-3 font-medium text-gray-900">
                        {row.key}
                        {row.leader && (
                          <span className="ml-1.5 rounded bg-blue-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-blue-700">리더</span>
                        )}
                      </td>
                      <td className="py-2 pr-3 text-gray-500">{row.dept ?? "—"}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-gray-600">{row.count}건</td>
                      <td className="py-2 text-right tabular-nums font-semibold text-gray-900">{fmtHours(row.hours)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Note>
            캘린더에서 "불참"으로 답한 사람과 회의실은 면접관에서 뺐어요. 캘린더에 일정을 추가하거나 고치면 10분 안에
            반영돼요. 이름 대신 영문 아이디로 보이는 면접관은 이름이 아직 등록되지 않은 분이에요.
          </Note>
        </>
      )}
    </Card>
  );
}
