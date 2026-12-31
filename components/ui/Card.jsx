import clsx from "clsx";

export function Card({ title, subtitle, right, className, children }) {
  return (
    <section className={clsx("rounded-2xl border border-gray-200 bg-white p-5 shadow-sm", className)}>
      {(title || subtitle || right) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h3 className="text-[15px] font-semibold text-gray-900">{title}</h3>}
            {subtitle && <p className="mt-1 text-[12.5px] text-gray-500">{subtitle}</p>}
          </div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}
