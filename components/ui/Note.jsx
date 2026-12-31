// 표본 부족·추정치 등 데이터 해석 주의사항을 차트 카드 하단에 작게 노출할 때 사용
export function Note({ children }) {
  return (
    <p className="mt-3 flex gap-1.5 rounded-lg bg-gray-50 px-3 py-2 text-[12px] leading-relaxed text-gray-500">
      <span aria-hidden>ⓘ</span>
      <span>{children}</span>
    </p>
  );
}
