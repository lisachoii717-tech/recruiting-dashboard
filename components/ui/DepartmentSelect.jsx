import clsx from "clsx";
import { DEPARTMENT_CODES } from "@/lib/data/constants";

// 포지션 부서는 인사 대시보드 조직도 코드 중에서만 고릅니다. 예전에 코드 밖의 값으로
// 저장된 포지션을 수정할 때 그 값이 조용히 사라지지 않도록, 목록에 없는 현재 값은
// "(기존값)"으로 따로 보여줍니다.
export function DepartmentSelect({ value, onChange, className }) {
  const isLegacy = value && !DEPARTMENT_CODES.includes(value);
  return (
    <select
      className={clsx(
        "w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[12.5px] text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500",
        className
      )}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">선택 안 함</option>
      {isLegacy && <option value={value}>{value} (기존값)</option>}
      {DEPARTMENT_CODES.map((d) => (
        <option key={d} value={d}>
          {d}
        </option>
      ))}
    </select>
  );
}
