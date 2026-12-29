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
