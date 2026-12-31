export const inputClass =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-[13.5px] text-gray-900 focus:outline-none focus:ring-1 focus:ring-blue-500";

export function Field({ label, required, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[12.5px] font-medium text-gray-600">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </span>
      {children}
    </label>
  );
}
