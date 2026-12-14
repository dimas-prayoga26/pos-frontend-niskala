import { useState } from "react";
import { currency, quantityDisplay } from "../../utils/format";
import { getStockValueTotal } from "../../utils/stockItems";

const CARD_CLASS = "min-h-[96px] rounded-lg bg-[#1f1f1f] p-4";
const SOON_CARD_CLASS =
  "flex min-h-[96px] items-center justify-center rounded-lg border border-dashed border-[#3a3a3a] p-4 text-sm font-medium text-[#777]";
const SOON_CARDS = 2;
const TOP_USED = 5;

// The 5 bahan baku that cost the most today, with how much was used.
const UsageTodayDialog = ({ items, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="usage-today-title"
      className="rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl"
      style={{ width: "min(92vw, 420px)" }}
      onClick={(event) => event.stopPropagation()}
    >
      <h3 id="usage-today-title" className="text-lg font-bold">Terpakai Hari Ini</h3>
      <ol className="mt-4 divide-y divide-[#333]">
        {items.map((item, index) => (
          <li key={item.stockItemId} className="flex items-center gap-3 py-2 text-sm">
            <span className="w-4 shrink-0 text-[#777]">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate font-semibold">{item.name}</span>
            <span className="shrink-0 text-[#ababab]">{quantityDisplay(item.quantity, item.unit)}</span>
            <span className="w-24 shrink-0 text-right font-semibold tabular-nums">{currency(item.cost)}</span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold text-[#f5f5f5]"
        >
          Tutup
        </button>
      </div>
    </div>
  </div>
);

// Four cards above the Bahan Baku table, laid out like Rekap Old. The first
// is the Nilai Asset of every bahan baku (Bahan Resep and Bukan Resep; the
// search and filter do not change it). The second, Terpakai Hari Ini, is the
// rupiah of bahan baku today's sales and Catat Masak used (usageToday, from
// /api/stock-item/usage/today), naming the top ones; it opens the top 5. The
// other two say "Segera hadir" until they get a figure.
const StockSummaryCards = ({ stockItems, usageToday }) => {
  const [showUsage, setShowUsage] = useState(false);
  const topUsed = (usageToday?.items || []).slice(0, TOP_USED);

  return (
    <section aria-label="Ringkasan Bahan Baku" className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className={CARD_CLASS}>
        <p className="text-xs font-medium text-[#ababab]">Total Nilai Aset</p>
        <p className="mt-2 text-2xl font-semibold text-[#f5f5f5]">{currency(getStockValueTotal(stockItems))}</p>
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        disabled={!topUsed.length}
        onClick={() => setShowUsage(true)}
        className={`${CARD_CLASS} min-w-0 text-left transition enabled:hover:bg-[#2a2a2a] disabled:cursor-default`}
      >
        <p className="text-xs font-medium text-[#ababab]">Terpakai Hari Ini</p>
        <p className="mt-2 text-2xl font-semibold text-[#f5f5f5]">{usageToday ? currency(usageToday.totalCost) : "-"}</p>
        <p className="mt-0.5 truncate text-xs text-[#ababab]">
          {topUsed.length ? topUsed.map((item) => item.name).join(", ") : "Belum ada"}
        </p>
      </button>
      {Array.from({ length: SOON_CARDS }, (_, index) => (
        <div key={index} className={SOON_CARD_CLASS}>
          Segera hadir
        </div>
      ))}
      {showUsage && <UsageTodayDialog items={topUsed} onClose={() => setShowUsage(false)} />}
    </section>
  );
};

export default StockSummaryCards;
