"use client";

// 전형 단계별 전환 퍼널을 깔때기(funnel) 모양으로 표시합니다.
// funnel: [{ stage, stageKey, count, conversion }]
// 1차면접 단계 이탈은 채용 프로세스 구조상 항상 가장 큰 병목이라(어쩔 수 없는 특성),
// 특정 단계를 경고색으로 강조하지 않고 전체를 하나의 그라데이션으로 통일합니다.
// 실제 인원 비율은 대부분 지원접수 대비 마지막 단계가 몇 %밖에 안 남아서, 폭을
// 인원수 비율 그대로 그리면 뒷부분이 거의 안 보일 만큼 급격히 좁아집니다. 라벨에
// 찍히는 숫자·%는 실제 값 그대로 두고, 도형 너비만 제곱근으로 완만하게 줄어들게
// 압축해서 "자연스러운 깔때기" 모양을 유지합니다.
const VIEW_W = 1000;
const VIEW_H = 210;
const BAND_TOP = 46;
const BAND_H = 120;
const CENTER_Y = BAND_TOP + BAND_H / 2;
const BLUE_DARK = "#1d4ed8";
const BLUE_LIGHT = "#93c5fd";
const MIN_HEIGHT_RATIO = 0.08;

// 각진 사다리꼴 여러 개를 이어붙이는 대신, 각 지점에서 수평으로 시작·끝나는 3차
// 베지어 곡선으로 위/아래 윤곽선을 이어서 하나의 부드러운 깔때기 실루엣을 만듭니다.
function buildFunnelPath(xs, heights, centerY) {
  const top = xs.map((x, i) => ({ x, y: centerY - heights[i] / 2 }));
  const bottom = xs.map((x, i) => ({ x, y: centerY + heights[i] / 2 })).reverse();

  let d = `M ${top[0].x},${top[0].y}`;
  for (let i = 1; i < top.length; i++) {
    const p0 = top[i - 1];
    const p1 = top[i];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX},${p0.y} ${midX},${p1.y} ${p1.x},${p1.y}`;
  }
  d += ` L ${bottom[0].x},${bottom[0].y}`;
  for (let i = 1; i < bottom.length; i++) {
    const p0 = bottom[i - 1];
    const p1 = bottom[i];
    const midX = (p0.x + p1.x) / 2;
    d += ` C ${midX},${p0.y} ${midX},${p1.y} ${p1.x},${p1.y}`;
  }
  return `${d} Z`;
}

export function FunnelShapeChart({ funnel }) {
  const n = funnel.length;
  const maxCount = Math.max(...funnel.map((f) => f.count), 1);
  const segW = VIEW_W / Math.max(n - 1, 1);

  const heights = funnel.map((f) => Math.max(Math.sqrt(f.count / maxCount) * BAND_H, BAND_H * MIN_HEIGHT_RATIO));
  const xs = funnel.map((_, i) => i * segW);
  const shapePath = buildFunnelPath(xs, heights, CENTER_Y);

  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="w-full" style={{ minWidth: 560 }}>
        <defs>
          <linearGradient id="funnelBlue" gradientUnits="userSpaceOnUse" x1={0} y1={0} x2={VIEW_W} y2={0}>
            <stop offset="0%" stopColor={BLUE_DARK} />
            <stop offset="100%" stopColor={BLUE_LIGHT} />
          </linearGradient>
        </defs>

        {/* 단계 라벨 (상단) */}
        {funnel.map((f, i) => (
          <text
            key={`label-${f.stageKey}`}
            x={xs[i]}
            y={22}
            textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
            fontSize={12.5}
            fontWeight={700}
            fill="#0f172a"
          >
            {f.stage}
          </text>
        ))}

        {/* 하나의 매끄러운 깔때기 실루엣 */}
        <path d={shapePath} fill="url(#funnelBlue)" />

        {/* 단계별 비율(%) — 도형 경계 없이 라벨만 표시 */}
        {funnel.map((f, i) => {
          const pct = maxCount ? Math.round((f.count / maxCount) * 1000) / 10 : 0;
          return (
            <text
              key={`pct-${f.stageKey}`}
              x={xs[i] + (i === 0 ? 8 : i === n - 1 ? -8 : 0)}
              y={CENTER_Y + 4}
              textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
              fontSize={12}
              fontWeight={700}
              fill="#fff"
              style={{ paintOrder: "stroke", stroke: "#1d4ed8", strokeWidth: 3 }}
            >
              {pct}%
            </text>
          );
        })}

        {/* 하단: 인원수 + 단계간 전환율 */}
        {funnel.map((f, i) => (
          <g key={`bottom-${f.stageKey}`}>
            <text
              x={xs[i]}
              y={VIEW_H - 24}
              textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
              fontSize={13}
              fontWeight={700}
              fill="#0f172a"
            >
              {f.count}명
            </text>
            {f.conversion != null && (
              <text
                x={xs[i]}
                y={VIEW_H - 8}
                textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                fontSize={11}
                fill="#94a3b8"
              >
                {f.conversion}% →
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
