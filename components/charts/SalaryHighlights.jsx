// 현재연봉 분석의 핵심 세 가지를 문장 대신 숫자 칸으로 먼저 보여줍니다.
// insights = computeCurrentSalaryInsights() 결과.
export function SalaryHighlights({ insights }) {
  const overages = insights.ceilingOverages;
  const gap = insights.juniorSeniorGapTop;
  const topDept = insights.byDepartment[0];

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {overages.length > 0 ? (
        <div className="flex flex-col gap-1.5 rounded-xl bg-red-50 px-4 py-3.5">
          <span className="text-[12px] font-semibold text-red-700">마지노선을 넘은 곳</span>
          <span className="text-[24px] font-bold leading-none text-red-600">▲ {overages.length}곳</span>
          <div className="mt-1 flex flex-col gap-0.5 text-[12px] text-red-700">
            {overages.map((o) => (
              <span key={`${o.position}-${o.label}`}>
                {o.position} {o.label} <b>+{o.overCeiling.toLocaleString("ko-KR")}만원</b>
              </span>
            ))}
          </div>
          <span className="mt-1 text-[11.5px] text-red-600">처우 기준을 다시 검토해 보세요</span>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 rounded-xl bg-emerald-50 px-4 py-3.5">
          <span className="text-[12px] font-semibold text-emerald-700">마지노선을 넘은 곳</span>
          <span className="text-[24px] font-bold leading-none text-emerald-700">없음</span>
          <span className="mt-1 text-[12px] text-emerald-700">모든 포지션이 마지노선 안이에요</span>
        </div>
      )}

      {gap && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-slate-50 px-4 py-3.5">
          <span className="text-[12px] font-semibold text-gray-500">주니어 → 시니어 연봉 차이</span>
          <span className="text-[24px] font-bold leading-none text-gray-900">+{gap.gap.toLocaleString("ko-KR")}만원</span>
          <span className="mt-1 text-[12px] text-gray-500">
            {gap.position} · 주니어 {gap.junior.avg.toLocaleString("ko-KR")} → 시니어 {gap.senior.avg.toLocaleString("ko-KR")}만원
          </span>
        </div>
      )}

      {topDept && (
        <div className="flex flex-col gap-1.5 rounded-xl bg-slate-50 px-4 py-3.5">
          <span className="text-[12px] font-semibold text-gray-500">현재연봉이 가장 높은 직군</span>
          <span className="text-[24px] font-bold leading-none text-gray-900">{topDept.label}</span>
          <span className="mt-1 text-[12px] text-gray-500">
            평균 {topDept.avg.toLocaleString("ko-KR")}만원 · 지원자 {topDept.sampleSize}명
          </span>
        </div>
      )}
    </div>
  );
}
