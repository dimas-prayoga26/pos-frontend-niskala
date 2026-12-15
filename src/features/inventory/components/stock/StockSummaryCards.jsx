import { currency } from "../../utils/format";
import { getStockValueTotal } from "../../utils/stockItems";

const CARD_CLASS = "min-h-[96px] rounded-lg bg-[#1f1f1f] p-4";
const SOON_CARD_CLASS =
  "flex min-h-[96px] items-center justify-center rounded-lg border border-dashed border-[#3a3a3a] p-4 text-sm font-medium text-[#777]";
const SOON_CARDS = 3;

// Four cards above the Bahan Baku table, laid out like Rekap Old. The first
// is the Nilai Asset of every bahan baku (Bahan Resep and Bukan Resep; the
// search and filter do not change it); the other three say "Segera hadir"
// until they get a figure.
const StockSummaryCards = ({ stockItems }) => (
  <section aria-label="Ringkasan Bahan Baku" className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <div className={CARD_CLASS}>
      <p className="text-xs font-medium text-[#ababab]">Total Nilai Aset</p>
      <p className="mt-2 text-2xl font-semibold text-[#f5f5f5]">{currency(getStockValueTotal(stockItems))}</p>
    </div>
    {Array.from({ length: SOON_CARDS }, (_, index) => (
      <div key={index} className={SOON_CARD_CLASS}>
        Segera hadir
      </div>
    ))}
  </section>
);

export default StockSummaryCards;
