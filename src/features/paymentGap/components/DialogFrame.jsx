import { useEffect } from "react";
import { FiX } from "react-icons/fi";

// A big modal of Gap Rekening: its title and Tutup on top (Escape closes it
// too), the rest is up to the children.
export default function DialogFrame({ id, title, widthClass, onClose, children }) {
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
    >
      <div className={`flex max-h-full w-full flex-col rounded-xl bg-[#1f1f1f] text-[#f5f5f5] shadow-xl ${widthClass}`}>
        <header className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <h2 id={id} className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="rounded-lg p-2 text-xl text-[#ababab] hover:bg-[#333] hover:text-[#f5f5f5]"
          >
            <FiX aria-hidden="true" />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

// A row of choices, one of them pressed. options: [{ value, label }].
export const Choices = ({ label, options, value, onChange, className = "" }) => (
  <div role="group" aria-label={label} className={`flex shrink-0 gap-2 overflow-x-auto scrollbar-hide px-4 sm:px-5 ${className}`}>
    {options.map((option) => (
      <button
        key={String(option.value)}
        type="button"
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
        className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ${
          option.value === value ? "bg-[#a79981] text-[#101010]" : "bg-[#262626] text-[#ababab] hover:text-[#f5f5f5]"
        }`}
      >
        {option.label}
      </button>
    ))}
  </div>
);
