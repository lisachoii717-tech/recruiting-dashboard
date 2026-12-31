import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";

const BAR = "#2a78d6";

// 진행 중 포지션마다 지원 → 서류합격 → 면접 → 오퍼 → 입사까지 몇 명이 왔는지(누적).
// 칸 아래 막대는 그 포지션 지원자 대비 비율이라, 어느 단계에서 확 줄어드는지 바로 보입니다.
export function PositionPipeline({ pipeline }) {
  const { stageLabels, rows } = pipeline;
  return (
    <Card
      title="진행 중 포지션 파이프라인"
      subtitle="포지션별로 각 단계까지 온 인원 · 긴급 → 오래 열린 순 → 상시채용"
      right={
        <Link href="/positions" className="shrink-0 text-[12.5px] font-semibold text-gray-500 hover:text-gray-900">
          자세히 보기 →
        </Link>
      }
    >
      {rows.length === 0 ? (
        <EmptyState title="진행 중인 포지션이 없어요" />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                <th className="pb-2 pr-3">포지션</th>
                <th className="pb-2 pr-3 text-right">오픈</th>
                {stageLabels.map((label) => (
                  <th key={label} className="pb-2 pr-3">
                    {label}
                  </th>
                ))}
                <th className="pb-2 text-right">진행 중</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const total = r.stages[0].count;
                return (
                  <tr key={r.positionId} className="border-b border-gray-100 last:border-none">
                    <td className="py-2.5 pr-3">
                      <span className="flex items-baseline gap-1">
                        <span className="w-3 shrink-0 text-amber-500">{r.isUrgent ? "★" : ""}</span>
                        <span className="font-semibold text-gray-900">{r.title}</span>
                        <span className="text-[11.5px] text-gray-400">
                          {[r.level, r.department].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </td>
                    <td
                      className={`py-2.5 pr-3 text-right tabular-nums ${
                        !r.isAlwaysOpen && (r.daysOpen ?? 0) >= 60 ? "font-semibold text-amber-600" : "text-gray-500"
                      }`}
                    >
                      {r.isAlwaysOpen ? (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">상시</span>
                      ) : r.daysOpen != null ? (
                        `${r.daysOpen}일`
                      ) : (
                        "—"
                      )}
                    </td>
                    {r.stages.map((s) => (
                      <td key={s.key} className="py-2.5 pr-3">
                        <div className="w-[64px]">
                          <span className={`tabular-nums ${s.count > 0 ? "font-semibold text-gray-900" : "text-gray-300"}`}>
                            {s.count}
                          </span>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${total ? (s.count / total) * 100 : 0}%`, backgroundColor: BAR }}
                            />
                          </div>
                        </div>
                      </td>
                    ))}
                    <td className="py-2.5 text-right">
                      {r.inProgress > 0 ? (
                        <span className="tabular-nums font-semibold text-gray-900">{r.inProgress}명</span>
                      ) : (
                        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-600">후보 없음</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
