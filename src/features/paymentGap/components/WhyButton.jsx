// Kenapa? under a figure that is not the sheet's, or a gap that is a minus.
export default function WhyButton({ label, onClick, className = "" }) {
  return (
    <button
      type="button"
      aria-label={`Kenapa ${label}`}
      onClick={onClick}
      className={`py-1 text-xs font-semibold text-[#d6c7ae] underline underline-offset-2 hover:text-[#f5f5f5] ${className}`}
    >
      Kenapa?
    </button>
  );
}
