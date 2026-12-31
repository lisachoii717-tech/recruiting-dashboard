import clsx from "clsx";

export function Button({ variant = "primary", className, ...props }) {
  return (
    <button
      className={clsx(
        "rounded-lg px-4 py-2 text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-slate-900 text-white hover:bg-slate-800",
        variant === "ghost" && "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50",
        className
      )}
      {...props}
    />
  );
}
