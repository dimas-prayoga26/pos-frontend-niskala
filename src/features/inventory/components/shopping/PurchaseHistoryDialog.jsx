import { useEffect, useState } from "react";
import { formatDayMonthYear } from "../../../../shared/lib/dates";
import { costDisplay, currency, quantityDisplay } from "../../utils/format";
import { getLogActionLabel, getLogDetail, packedQuantityLabel, unitPriceLabel } from "../../utils/shopping";

const tabClass = (isActive) =>
  `rounded-md px-4 py-2 transition-colors ${
    isActive ? "bg-[#a79981] text-[#101010]" : "text-[#ababab] hover:bg-[#333] hover:text-white"
  }`;

const StatCard = ({ label, children, valueClassName = "" }) => (
  <div className="rounded-lg bg-[#262626] p-3">
    <span className="block text-xs font-semibold text-[#ababab]">{label}</span>
    <strong className={`mt-1 block ${valueClassName}`.trim()}>{children}</strong>
  </div>
);

// Purchase history and activity log of one item. costLabel names the moving
// average: COGS for bahan baku, Harga Rata-rata for barang Lainnya (never in
// HPP). showStock false (barang Lainnya that are spent, e.g. wifi): what was
// bought and spent instead of stok, nilai asset and harga rata-rata. Escape or
// a backdrop click closes it.
const PurchaseHistoryDialog = ({
  group,
  isAdmin,
  onClose,
  onEditItem,
  onDeleteItem,
  isDeleting,
  onOpenReceipts,
  showUnits = true,
  costLabel = "COGS",
  showStock = true,
}) => {
  const [tab, setTab] = useState("history");
  // Barang Lainnya (showUnits false) are counted per piece.
  const qty = (value, unit) => quantityDisplay(value, showUnits ? unit : "");
  const cost = (value, unit) => (showUnits ? costDisplay(value, unit) : currency(value));
  const bought = group.histories.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const spent = group.histories.reduce((sum, item) => sum + Number(item.total || 0), 0);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const handleClose = (event) => {
    event?.preventDefault();
    event?.stopPropagation();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shopping-history-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="max-h-[88vh] w-full max-w-6xl overflow-y-auto rounded-xl bg-[#1f1f1f] p-5 text-[#f5f5f5] shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex flex-col gap-3 border-b border-[#333] pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 id="shopping-history-title" className="text-xl font-bold">
              {group.itemName}
            </h2>
            <p className="mt-1 text-sm text-[#ababab]">
              {group.purchaseCount} history pembelian
              {group.category && ` · ${group.category}`}
            </p>
          </div>
          <button
            type="button"
            onMouseDown={handleClose}
            onClick={handleClose}
            className="w-fit rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5]"
          >
            Tutup
          </button>
        </div>
        <div className={`mb-4 grid grid-cols-1 gap-2 text-sm ${showStock ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {showStock ? (
            <>
              <StatCard label="Stok Sekarang">
                {group.stock == null ? "-" : qty(group.stock, group.stockUnit)}
              </StatCard>
              <StatCard label="Nilai Asset">{currency(group.stockValue)}</StatCard>
            </>
          ) : (
            <>
              <StatCard label="Jumlah Dibeli">{qty(bought, group.stockUnit)}</StatCard>
              <StatCard label="Total Belanja">{currency(spent)}</StatCard>
            </>
          )}
          {showStock && (
            <StatCard label={`${costLabel} Sekarang`} valueClassName="text-[#f6d365]">
              {cost(group.averageCost, group.stockUnit)}
            </StatCard>
          )}
        </div>
        <div className="mb-4 flex w-fit rounded-lg bg-[#181818] p-1 text-sm font-semibold">
          <button type="button" onClick={() => setTab("history")} className={tabClass(tab === "history")}>
            Riwayat
          </button>
          <button type="button" onClick={() => setTab("logs")} className={tabClass(tab === "logs")}>
            Log Aktivitas
          </button>
        </div>

        {tab === "history" ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[#ababab]">
                <tr>
                  <th className="p-2">Tanggal</th>
                  <th className="p-2">Toko</th>
                  <th className="p-2">Merk</th>
                  <th className="p-2">{showUnits ? "Gramasi" : "Qty"}</th>
                  <th className="p-2 text-right">{showUnits ? "Harga Satuan" : "Harga per Barang"}</th>
                  <th className="p-2 text-right">Jumlah</th>
                  {showStock && <th className="p-2 text-right">Masuk Stok</th>}
                  {showStock && <th className="p-2 text-right">{costLabel} Setelah</th>}
                  {isAdmin && <th className="p-2 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody>
                {group.histories.map((item) => (
                  <tr key={item.id} className="border-t border-[#444]">
                    <td className="whitespace-nowrap p-2">
                      {formatDayMonthYear(item.purchaseDate)}
                      <p className="text-xs text-[#ababab]">
                        #{item.purchaseId} - {item.paymentMethod}
                      </p>
                      {(isAdmin || item.attachments?.length > 0) && (
                        <button
                          type="button"
                          onClick={() => onOpenReceipts(item.purchaseId)}
                          className="mt-1 rounded-md border border-[#a79981]/40 px-2 py-0.5 text-xs font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10"
                        >
                          {item.attachments?.length ? `Bukti (${item.attachments.length})` : "+ Bukti"}
                        </button>
                      )}
                    </td>
                    <td className="p-2">
                      {item.supplierName}
                      {item.itemNote && <p className="text-xs italic text-[#ababab]">{item.itemNote}</p>}
                    </td>
                    <td className="p-2">{item.merkName || <span className="text-[#ababab]">-</span>}</td>
                    <td className="p-2">
                      {showUnits ? packedQuantityLabel(item.quantity, item.unit, item.packSize, item.stockUnit) : qty(item.quantity, item.unit)}
                    </td>
                    <td className="p-2 text-right">{unitPriceLabel(item)}</td>
                    <td className="p-2 text-right">
                      {currency(item.total)}
                      {item.costTotal != null && item.costTotal !== item.total && (
                        <p className="text-xs text-[#ababab]" title="Termasuk bagian ongkir, diskon, dan PPN nota">
                          {item.stockQuantity != null && "Masuk stok: "}
                          {currency(item.costTotal)}
                        </p>
                      )}
                    </td>
                    {showStock && (
                      <td className="p-2 text-right">
                        {item.stockQuantity == null ? "-" : qty(item.stockQuantity, item.stockUnit)}
                      </td>
                    )}
                    {showStock && (
                      <td className="p-2 text-right">
                        {cost(item.stockAverageCost, item.stockUnit)}
                        <p className="text-xs text-[#ababab]">Nilai: {currency(item.stockValueAfter)}</p>
                      </td>
                    )}
                    {isAdmin && (
                      <td className="p-2 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            // Here note is the nota's catatan; the barang's is itemNote.
                            onClick={() => onEditItem({ ...item, note: item.itemNote || "" })}
                            className="rounded-md bg-[#2b2b2b] px-3 py-1.5 text-sm font-semibold text-[#f5f5f5] hover:bg-[#3a3a3a]"
                          >
                            Update
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteItem(item)}
                            disabled={isDeleting}
                            className="rounded-md bg-[#331f1f] px-3 py-1.5 text-sm font-semibold text-red-300 hover:bg-[#442424] disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[#ababab]">
                <tr>
                  <th className="p-2">Waktu</th>
                  <th className="p-2">User</th>
                  <th className="p-2">Aksi</th>
                  <th className="p-2">Detail</th>
                </tr>
              </thead>
              <tbody>
                {(group.logs || []).map((log) => (
                  <tr key={log.id} className="border-t border-[#444]">
                    <td className="whitespace-nowrap p-2">
                      {new Date(log.createdAt).toLocaleString("id-ID")}
                    </td>
                    <td className="p-2">{log.userName || "-"}</td>
                    <td className="p-2 font-semibold">{getLogActionLabel(log)}</td>
                    <td className="p-2 text-[#ababab]">{getLogDetail(log)}</td>
                  </tr>
                ))}
                {!(group.logs || []).length && (
                  <tr>
                    <td className="p-3 text-center text-[#ababab]" colSpan={4}>
                      Belum ada log aktivitas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default PurchaseHistoryDialog;
