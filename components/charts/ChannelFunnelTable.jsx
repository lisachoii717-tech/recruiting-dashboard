"use client";

import { Fragment, useState } from "react";
import clsx from "clsx";
import { Badge } from "@/components/ui/Badge";
import { fmtWon } from "@/lib/format";

const VERDICT_TONE = { 유지: "emerald", 재검토: "red", 주시: "amber", 판단보류: "gray" };
// 표본이 이 미만이면 채널 ROI 판단이 대부분 "판단보류"라 기본으로는 접어두고
// 필요할 때만 펼쳐서 봅니다.
const SMALL_SAMPLE_THRESHOLD = 5;

// 직전 단계 대비 전환율이 높을수록 칸 배경을 진한 파란색으로 — 숫자를 하나하나
// 안 읽어도 어디서 잘 넘어가고 어디서 확 빠지는지 색 농도로 먼저 눈에 들어오게 합니다.
// 배경이 진해지면(alpha가 클수록) 어두운 글씨는 안 보이니 글씨색도 같이 밝게 바꿉니다.
function stepShade(conv) {
  if (conv == null) return { style: undefined, dark: false };
  const alpha = Math.max(0, Math.min(1, conv / 100)) * 0.35;
  return { style: { backgroundColor: `rgba(29, 78, 216, ${alpha})` }, dark: alpha > 0.18 };
}

function ChannelRows({ channelFunnels, stageLabels }) {
  return (
    <>
      {channelFunnels.map((cf) => (
        <tr key={cf.channelId} className="border-b border-gray-100 last:border-none align-top">
          <td className="py-2.5 pr-3 font-semibold text-gray-900 whitespace-nowrap">
            {cf.channel}
            <div className="text-[11px] font-normal text-gray-400">{cf.total}명</div>
          </td>
          {cf.stagePcts.map((pct, i) => {
            const shade = stepShade(cf.stepConversions[i]);
            return (
              <Fragment key={i}>
                <td className="py-2.5 pr-2 whitespace-nowrap rounded" style={shade.style}>
                  <div className={clsx("font-semibold tabular-nums", shade.dark ? "text-white" : "text-gray-900")}>{pct}%</div>
                  <div className={clsx("text-[11.5px] tabular-nums", shade.dark ? "text-blue-50" : "text-gray-400")}>
                    {cf.stageCounts[i]}명
                  </div>
                </td>
                {i < cf.stagePcts.length - 1 && (
                  <td className="py-2.5 pr-2">
                    <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-full bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-500">
                      {cf.stepConversions[i + 1] ?? "—"}% →
                    </span>
                  </td>
                )}
              </Fragment>
            );
          })}
          <td className="py-2.5 pr-2">
            <div className="flex items-center gap-1.5" title={cf.verdictReason}>
              <Badge tone={VERDICT_TONE[cf.verdict]}>{cf.verdict}</Badge>
              {cf.cph != null && <span className="whitespace-nowrap text-[11.5px] font-medium text-gray-500">CPH {fmtWon(cf.cph)}</span>}
            </div>
          </td>
        </tr>
      ))}
    </>
  );
}

// 채널별 유입 및 전환 퍼널 — 채널을 행으로, 전형 단계를 열로 하는 퍼널 표.
// 단계 사이에는 직전 단계 대비 전환율을 화살표 뱃지로 보여주고, 각 칸 배경은
// 그 전환율 높낮이에 따라 진하기가 달라집니다. 표본이 작은 채널은 접어둡니다.
export function ChannelFunnelTable({ channelFunnels, stageLabels }) {
  const [showSmall, setShowSmall] = useState(false);
  const main = channelFunnels.filter((cf) => cf.total >= SMALL_SAMPLE_THRESHOLD);
  const small = channelFunnels.filter((cf) => cf.total < SMALL_SAMPLE_THRESHOLD);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] border-collapse text-[14px]">
        <thead>
          <tr className="border-b border-gray-200 text-left text-[12.5px] font-semibold text-gray-400">
            <th className="pb-2 pr-3">지원경로</th>
            {stageLabels.map((label, i) => (
              <Fragment key={label}>
                <th className="pb-2 pr-2 whitespace-nowrap">{label}</th>
                {i < stageLabels.length - 1 && <th className="pb-2 pr-2 w-12" />}
              </Fragment>
            ))}
            <th className="pb-2 pr-2 whitespace-nowrap">채널 ROI 판정</th>
          </tr>
        </thead>
        <tbody>
          <ChannelRows channelFunnels={main} stageLabels={stageLabels} />
        </tbody>
      </table>

      {small.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowSmall((v) => !v)}
            className="mt-2 flex items-center gap-1.5 rounded-lg px-1 py-1 text-[12px] font-semibold text-gray-400 hover:text-gray-600"
          >
            <span className={clsx("text-[10px] transition-transform", showSmall && "rotate-90")}>▸</span>
            표본 {SMALL_SAMPLE_THRESHOLD}명 미만 소규모 채널 {small.length}개 {showSmall ? "접기" : "더보기"}
          </button>
          {showSmall && (
            <table className="mt-1 w-full min-w-[820px] border-collapse border-t border-gray-100 text-[14px]">
              <tbody>
                <ChannelRows channelFunnels={small} stageLabels={stageLabels} />
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}
