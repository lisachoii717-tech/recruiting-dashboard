"use client";

import { Fragment, useState } from "react";
import clsx from "clsx";

// 채용 플랫폼별 평균 근속·퇴사율 표. 플랫폼 수가 몇 개 안 되는데 산점도 차트(420px 고정
// 높이)로 그리면 공간만 많이 차지해서, 평균 근속이 긴 순으로 표+막대로 훨씬 짧게 보여줍니다.
// 플랫폼 이름을 누르면 그 플랫폼으로 들어온 사람들을 근속 긴 순으로 펼쳐볼 수 있습니다.
export function PlatformTenureTable({ data, employeesByPlatform = {} }) {
  const [expanded, setExpanded] = useState(() => new Set());
  const maxTenure = Math.max(...data.map((d) => d.avgTenureMonths), 1);

  function toggle(platform) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(platform)) next.delete(platform);
      else next.add(platform);
      return next;
    });
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-[13.5px]">
        <thead>
          <tr className="border-b border-gray-200 text-left text-[11.5px] font-semibold text-gray-400">
            <th className="pb-2 pr-3">채용 플랫폼</th>
            <th className="pb-2 pr-3">인원</th>
            <th className="pb-2 pr-3">평균 근속</th>
            <th className="pb-2">퇴사율</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => {
            const employees = employeesByPlatform[d.platform] ?? [];
            const isOpen = expanded.has(d.platform);
            return (
              <Fragment key={d.platform}>
                <tr className="border-b border-gray-100 last:border-none">
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggle(d.platform)}
                      disabled={employees.length === 0}
                      className="flex items-center gap-1.5 font-semibold text-gray-900 hover:text-blue-700 disabled:cursor-default disabled:hover:text-gray-900"
                    >
                      <span className={clsx("text-[9px] text-gray-400 transition-transform", isOpen && "rotate-90")}>▸</span>
                      {d.platform}
                    </button>
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap text-gray-500">
                    {d.count}명 <span className="text-gray-400">(재직 {d.active}·퇴사 {d.exited})</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 shrink-0 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.max((d.avgTenureMonths / maxTenure) * 100, 4)}%` }}
                        />
                      </div>
                      <span className="whitespace-nowrap font-semibold tabular-nums text-gray-700">{d.avgTenureMonths}개월</span>
                    </div>
                  </td>
                  <td className="py-2.5">
                    <span
                      className={clsx(
                        "whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-semibold",
                        d.exitRate >= 50
                          ? "bg-red-50 text-red-600"
                          : d.exitRate >= 25
                            ? "bg-amber-50 text-amber-600"
                            : "bg-emerald-50 text-emerald-600"
                      )}
                    >
                      {d.exitRate}%
                    </span>
                  </td>
                </tr>
                {isOpen && employees.length > 0 && (
                  <tr className="border-b border-gray-100 bg-gray-50/60 last:border-none">
                    <td colSpan={4} className="py-2.5 pl-6 pr-3">
                      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-4">
                        {employees.map((e) => (
                          <div
                            key={`${e.name}-${e.hireDate}`}
                            className="flex min-w-0 items-baseline gap-1.5 text-[12.5px]"
                          >
                            <span className="shrink-0 font-medium text-gray-700">{e.name}</span>
                            <span className="truncate tabular-nums text-gray-400">{e.tenureMonths}개월</span>
                          </div>
                        ))}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
