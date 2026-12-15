import { useQuery } from "@tanstack/react-query";
import { formatDayMonthYear } from "../../../../shared/lib/dates";
import { getStockUsageHistory } from "../../api";
import { quantityDisplay } from "../../utils/format";

// Riwayat Pakai of a bahan baku (⋮ or its Terakhir Dipakai date): its last 5
// days of use by sales and Catat Masak, each with what it used and the stock
// left at the end of that day (worked back from today's stock by the server).
const UsageHistoryDialog = ({ item, onClose }) => {
  const stockItemId = item.id || item._id;
  const { data, isPending, isError } = useQuery({
    queryKey: ["stock-usage-history", stockItemId],
    queryFn: () => getStockUsageHistory(stockItemId),
  });
  const usage = data?.data?.data;
  const history = usage?.history || [];
  const unit = usage?.unit || item.unit;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-label={`Riwayat pakai ${item.name}`}
        className="max-h-[92vh] overflow-y-auto rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl"
        style={{ width: "min(94vw, 520px)" }}
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-[#333] pb-3">
          <div>
            <h3 className="text-lg font-bold">Riwayat Pakai {item.name}</h3>
            <p className="mt-1 text-sm text-[#ababab]">5 hari pemakaian terakhir.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold text-[#f5f5f5]"
          >
            Tutup
          </button>
        </div>

        {isPending && <p className="text-sm text-[#ababab]">Memuat riwayat pakai...</p>}
        {isError && <p className="text-sm text-red-400">Riwayat pakai belum bisa dimuat.</p>}
        {!isPending && !isError && history.length === 0 && (
          <p className="text-sm text-[#ababab]">Belum pernah dipakai.</p>
        )}

        {history.length > 0 && (
          <table className="w-full text-left text-sm">
            <thead className="bg-[#333] text-[#ababab]">
              <tr>
                <th className="p-3">Tanggal</th>
                <th className="p-3 text-right">Terpakai</th>
                <th className="p-3 text-right">Sisa Stok</th>
              </tr>
            </thead>
            <tbody>
              {history.map((day) => (
                <tr key={day.date} className="border-b border-[#333]">
                  <td className="p-3">{formatDayMonthYear(day.date)}</td>
                  <td className="p-3 text-right font-semibold">{quantityDisplay(day.quantity, unit)}</td>
                  <td className="p-3 text-right font-semibold">
                    {usage.isUnlimited ? "Bebas Stok" : quantityDisplay(day.stockAfter, unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default UsageHistoryDialog;
