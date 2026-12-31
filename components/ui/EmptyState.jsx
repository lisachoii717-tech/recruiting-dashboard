export function EmptyState({ title = "표시할 데이터가 없습니다", detail }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-gray-200 py-10 text-center">
      <p className="text-[13.5px] font-medium text-gray-500">{title}</p>
      {detail && <p className="max-w-sm text-[12.5px] text-gray-400">{detail}</p>}
    </div>
  );
}
