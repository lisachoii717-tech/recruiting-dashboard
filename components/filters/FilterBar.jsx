"use client";

import { PERIOD_OPTIONS, DEFAULT_FILTERS } from "@/lib/filters";

const selectClass =
  "rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500";

// 기간/부서/포지션/(채널) 공통 필터바. channels를 넘기지 않으면 채널 선택은 숨깁니다.
export function FilterBar({ filters, onChange, departments, positions, channels }) {
  const isDefault = Object.keys(DEFAULT_FILTERS).every((k) => filters[k] === DEFAULT_FILTERS[k]);
  const positionsForDept = positions.filter((p) => filters.department === "all" || p.department === filters.department);

  function set(key, value) {
    const next = { ...filters, [key]: value };
    if (key === "department" && value !== "all") {
      const stillValid = positions.find((p) => p.id === filters.positionId)?.department === value;
      if (!stillValid) next.positionId = "all";
    }
    if (key === "positionId" && value !== "all") next.department = "all";
    onChange(next);
  }

  const chips = [];
  if (filters.period !== "all") chips.push(["period", PERIOD_OPTIONS.find((p) => p[0] === filters.period)?.[1]]);
  if (filters.department !== "all") chips.push(["department", filters.department]);
  if (filters.positionId !== "all") chips.push(["positionId", positions.find((p) => p.id === filters.positionId)?.title ?? filters.positionId]);
  if (channels && filters.channelId !== "all") chips.push(["channelId", channels.find((c) => c.id === filters.channelId)?.name ?? filters.channelId]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select className={selectClass} value={filters.period} onChange={(e) => set("period", e.target.value)}>
        {PERIOD_OPTIONS.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <select className={selectClass} value={filters.department} onChange={(e) => set("department", e.target.value)}>
        <option value="all">전체 부서</option>
        {departments.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
      <select className={selectClass} value={filters.positionId} onChange={(e) => set("positionId", e.target.value)}>
        <option value="all">전체 포지션</option>
        {positionsForDept.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
      {channels && (
        <select className={selectClass} value={filters.channelId} onChange={(e) => set("channelId", e.target.value)}>
          <option value="all">전체 채널</option>
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      )}
      {!isDefault && (
        <button type="button" className="text-[12px] font-semibold text-blue-600 hover:text-blue-700" onClick={() => onChange(DEFAULT_FILTERS)}>
          필터 초기화 ✕
        </button>
      )}
      {chips.map(([key, label]) => (
        <span key={key} className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 py-1 pl-2.5 pr-1.5 text-[11.5px] font-medium text-blue-700">
          {label}
          <button type="button" onClick={() => set(key, "all")} className="text-blue-500 hover:text-blue-700">
            ✕
          </button>
        </span>
      ))}
    </div>
  );
}
