import { SERVICE_CHOICES } from "./serviceLists";

// Dipakai saat: Semua | Dine In | Take Away, for a bahan baku line.
export default function ServiceScopeToggle({ value, onChange, label = "Dipakai saat", disabled = false }) {
  return (
    <div className="flex items-center gap-3">
      <span className="shrink-0 text-xs font-semibold text-[#ababab]">{label}</span>
      <div role="group" aria-label={label} className="flex flex-1 rounded-lg bg-[#262626] p-1 sm:flex-none">
        {SERVICE_CHOICES.map((choice) => (
          <button
            key={choice.scope}
            type="button"
            aria-pressed={value === choice.scope}
            disabled={disabled}
            onClick={() => onChange(choice.scope)}
            className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-bold disabled:opacity-50 ${
              value === choice.scope ? choice.activeClass : "text-[#ababab]"
            }`}
          >
            {choice.label}
          </button>
        ))}
      </div>
    </div>
  );
}
