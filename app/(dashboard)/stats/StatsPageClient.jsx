"use client";

import { useMemo, useState } from "react";
import {
  computePlatformTenureStats,
  computeEmployeesByPlatform,
  computeHireRoster,
  computeInternRoster,
  computeOverallRecruitingRoi,
  normalize,
} from "@/lib/data/compute";
import { fmtWon, fmtDate } from "@/lib/format";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { KpiCard } from "@/components/ui/KpiCard";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PlatformTenureTable } from "@/components/charts/PlatformTenureTable";

const selectClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500";
// 최근 입사자 명단 전용 기간 옵션 — 근속 확인 용도라 30/90/180일보다 긴 기간이 필요합니다.
const HIRE_ROSTER_PERIOD_OPTIONS = [
  ["90", "최근 90일"],
  ["180", "최근 180일"],
  ["365", "최근 1년"],
  ["all", "전체 기간"],
];

export function StatsPageClient({ raw }) {
  const [hirePeriod, setHirePeriod] = useState("90");
  const [hireDepartment, setHireDepartment] = useState("all");

  const platformTenureStats = useMemo(() => computePlatformTenureStats(raw), [raw]);
  const employeesByPlatform = useMemo(() => {
    const map = {};
    platformTenureStats.forEach((p) => {
      map[p.platform] = computeEmployeesByPlatform(raw, p.platform, 100).filter((e) => !e.exitDate);
    });
    return map;
  }, [raw, platformTenureStats]);
  const hireRoster = useMemo(
    () => computeHireRoster(raw, { period: hirePeriod, department: hireDepartment }),
    [raw, hirePeriod, hireDepartment]
  );
  const internRoster = useMemo(() => computeInternRoster(raw), [raw]);
  const roi = useMemo(() => computeOverallRecruitingRoi(raw), [raw]);
  const { departments } = useMemo(() => normalize(raw), [raw]);


  return (
    <>
      <PageHeader title="채용 통계" subtitle="채용 비용과 근속·퇴사까지 합쳐서, 어느 채널로 뽑은 사람이 실제로 남는지 봅니다" />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          primary
          label="총 채용 ROI (연 환산 실효 CPH)"
          value={roi.costPerRetainedYear != null ? fmtWon(roi.costPerRetainedYear) : "—"}
          caption="이번 연도 CPH ÷ 평균 근속(연) — 빨리 나가면 실질 비용이 커집니다"
        />
        <KpiCard
          label="채용 1명당 비용(CPH)"
          value={roi.avgCph != null ? fmtWon(roi.avgCph) : "—"}
          caption={`이번 연도 채용비용 ${fmtWon(roi.totalSpend)} ÷ 이번 연도 입사자 ${roi.totalHires}명 (임직원 마스터 기준)`}
        />
        <KpiCard
          label="평균 근속"
          value={roi.avgTenureMonths ?? "—"}
          unit={roi.avgTenureMonths != null ? "개월" : undefined}
          caption={`임직원 마스터 최근 3년 · 표본 ${roi.tenureSampleSize}명`}
        />
        <KpiCard
          label="전체 퇴사율"
          value={roi.exitRate != null ? `${roi.exitRate}%` : "—"}
          caption="같은 표본 기준"
        />
      </div>

      <Card
        title="채용 플랫폼별 근속 통계"
        subtitle="피플팀 임직원 마스터 기준 · 최근 3년 입사자 · 인턴지원사업(계약직 특성)은 비교 왜곡을 막기 위해 제외 · 채용 퍼널의 채널 ROI 판정과는 별개 데이터입니다"
      >
        {platformTenureStats.length === 0 ? (
          <EmptyState title="근속 통계 데이터가 없습니다" />
        ) : (
          <PlatformTenureTable data={platformTenureStats} employeesByPlatform={employeesByPlatform} />
        )}
      </Card>

      <Card
        title="최근 입사자"
        subtitle={`정규 채용 기준, 언제·어느 채널로·어느 부서에 뽑았고 지금 상태가 어떤지 봅니다 · ${hireRoster.length}명`}
      >
        <div className="mb-3 flex items-center gap-2">
          <select className={selectClass} value={hirePeriod} onChange={(e) => setHirePeriod(e.target.value)}>
            {HIRE_ROSTER_PERIOD_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select className={selectClass} value={hireDepartment} onChange={(e) => setHireDepartment(e.target.value)}>
            <option value="all">전체 부서</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <span className="text-[11.5px] text-gray-400">입사일 기준</span>
        </div>
        {hireRoster.length === 0 ? (
          <EmptyState title="조건에 맞는 입사자가 없습니다" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                  <th className="pb-2 pr-3">이름</th>
                  <th className="pb-2 pr-3">부서</th>
                  <th className="pb-2 pr-3">포지션</th>
                  <th className="pb-2 pr-3">채용 플랫폼</th>
                  <th className="pb-2 pr-3">입사일</th>
                  <th className="pb-2 pr-3">근속기간</th>
                  <th className="pb-2">상태</th>
                </tr>
              </thead>
              <tbody>
                {hireRoster.map((h) => {
                  const tone =
                    h.status === "재직중"
                      ? "emerald"
                      : h.status === "퇴사" || h.status === "종료"
                        ? "gray"
                        : h.status.includes("수습")
                          ? "amber"
                          : "blue";
                  return (
                    <tr key={h.id} className="border-b border-gray-100 last:border-none">
                      <td className="py-2.5 pr-3 font-semibold text-gray-900">{h.name}</td>
                      <td className="py-2.5 pr-3">
                        <Badge>{h.department}</Badge>
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-gray-700">{h.positionTitle}</td>
                      <td className="py-2.5 pr-3 text-gray-500">{h.channel}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-gray-600">{fmtDate(h.hireDate)}</td>
                      <td className="py-2.5 pr-3 tabular-nums text-gray-600">{h.tenureMonths}개월</td>
                      <td className="py-2.5">
                        <Badge tone={tone}>{h.status}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="인턴 현황"
        subtitle="정부지원사업 인턴이에요 — 데이터 관리에서 인사 데이터를 올리면 자동으로 바뀌고, 채용 퍼널·TTF·비용 지표와는 따로 봐요"
      >
        {internRoster.length === 0 ? (
          <EmptyState title="등록된 인턴이 없습니다" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
                  <th className="pb-2 pr-3">이름</th>
                  <th className="pb-2 pr-3">부서</th>
                  <th className="pb-2 pr-3">직무</th>
                  <th className="pb-2 pr-3">기간</th>
                  <th className="pb-2">상태</th>
                </tr>
              </thead>
              <tbody>
                {internRoster.map((i) => (
                  <tr key={i.internId} className="border-b border-gray-100 last:border-none">
                    <td className="py-2.5 pr-3 text-[13.5px] font-semibold text-gray-900">{i.name}</td>
                    <td className="py-2.5 pr-3"><Badge>{i.department}</Badge></td>
                    <td className="py-2.5 pr-3 font-medium text-gray-700">{i.role || "—"}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-gray-600">
                      {fmtDate(i.startDate)} <span className="text-gray-400">→</span> {i.endDate ? fmtDate(i.endDate) : "미정"}
                    </td>
                    <td className="py-2.5">
                      <Badge tone={i.active ? "emerald" : "gray"}>{i.active ? "재직중" : "종료"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
