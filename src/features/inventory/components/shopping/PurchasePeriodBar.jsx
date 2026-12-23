import OrderDateRangeFilter from "../../../orders/components/OrderDateRangeFilter";
import { PERIOD_OPTIONS } from "../../utils/periods";

const fieldClass =
  "rounded-lg border border-[#555] bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none focus:border-[#d6c7ae] disabled:opacity-50";
const exportClass =
  "rounded-lg border border-[#a79981]/50 px-3 py-2 text-sm font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10 disabled:opacity-50";

// Area Filter Global of the Belanja page: the period (Hari Ini, Minggu Ini,
// Bulan Ini, Tahun Ini, Semua Waktu, Custom Date) of the history and its TOTAL
// PENGELUARAN, and the Excel / PDF export of what is shown. Custom Date uses
// the same calendar picker as the orders. It applies to every tab. rangeText:
// the days of the period, under its select ("" when the select or the picker
// already says it: Semua Waktu, Custom Date).
const PurchasePeriodBar = ({ period, onPeriodChange, customRange, onCustomRangeChange, rangeText, onExport, isExporting }) => (
  <div
    role="group"
    aria-label="Filter periode"
    className="mb-4 flex flex-wrap items-start justify-between gap-3 rounded-lg bg-[#181818] p-3"
  >
    <div className="flex flex-wrap items-start gap-2 text-sm">
      <label htmlFor="belanja-period" className="py-2 font-semibold text-[#ababab]">
        Periode
      </label>
      <div>
        <select
          id="belanja-period"
          aria-describedby={rangeText ? "belanja-period-range" : undefined}
          value={period}
          onChange={(event) => onPeriodChange(event.target.value)}
          className={fieldClass}
        >
          {PERIOD_OPTIONS.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
        {rangeText && (
          <p id="belanja-period-range" className="mt-1.5 text-xs text-[#ababab]">
            {rangeText}
          </p>
        )}
      </div>
      {period === "custom" && (
        <OrderDateRangeFilter
          label=""
          inputId="belanja-date-range"
          dateRange={{ startDate: customRange.from, endDate: customRange.to }}
          onChange={({ startDate, endDate }) => onCustomRangeChange({ from: startDate, to: endDate })}
        />
      )}
    </div>
    <div className="flex gap-2">
      <button type="button" onClick={() => onExport("excel")} disabled={isExporting} className={exportClass}>
        Export Excel
      </button>
      <button type="button" onClick={() => onExport("pdf")} disabled={isExporting} className={exportClass}>
        Export PDF
      </button>
    </div>
  </div>
);

export default PurchasePeriodBar;
