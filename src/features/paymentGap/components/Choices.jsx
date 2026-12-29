import { useEffect, useRef } from "react";
import { formatMonth } from "../utils/paymentGap";

// A row of choices, one of them pressed. options: [{ value, label }]. On a phone
// the row is wider than the screen: it moves to the pressed one.
export default function Choices({ label, options, value, onChange, className = "" }) {
  const row = useRef(null);
  useEffect(() => {
    const pressed = row.current.querySelector("[aria-pressed=true]");
    if (pressed) row.current.scrollLeft = pressed.offsetLeft - (row.current.clientWidth - pressed.offsetWidth) / 2;
  }, [value]);

  return (
    <div ref={row} role="group" aria-label={label} className={`relative flex shrink-0 gap-2 overflow-x-auto scrollbar-hide ${className}`}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ${
            option.value === value ? "bg-[#a79981] text-[#101010]" : "bg-white/5 text-[#ababab] hover:text-[#f5f5f5]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

// The months of a year; value null is all of them.
export const MonthChoices = ({ months, ...props }) => (
  <Choices
    label="Bulan"
    options={[null, ...months].map((month) => ({ value: month, label: month ? formatMonth(month).split(" ")[0] : "Semua Bulan" }))}
    {...props}
  />
);
