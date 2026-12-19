import { useEffect } from "react";
import { formatDayMonthYear } from "../../../../shared/lib/dates";
import { currency } from "../../utils/format";
import { notaNumbers } from "../../utils/shopping";

// Hapus Nota: a last look at what goes (toko, tanggal, barang, total) before
// the nota, its stock and its saldo are taken back.
const PurchaseNotaDeleteDialog = ({ nota, onConfirm, onCancel, isDeleting }) => {
  useEffect(() => {
    const closeOnEscape = (event) => event.key === "Escape" && !isDeleting && onCancel();
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isDeleting, onCancel]);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nota-delete-title"
    >
      <div className="w-full max-w-md rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl">
        <h2 id="nota-delete-title" className="text-lg font-bold">
          Hapus Nota {notaNumbers(nota)}?
        </h2>
        <div className="mt-3 rounded-lg bg-[#1f1f1f] p-3 text-sm">
          <div className="flex justify-between gap-3">
            <strong>{nota.supplierName}</strong>
            <strong className="whitespace-nowrap">{currency(nota.total)}</strong>
          </div>
          <p className="mt-1 text-[#ababab]">{formatDayMonthYear(nota.date)}</p>
          <p className="mt-1 text-[#ababab]">{nota.items.map((item) => item.itemName).join(", ")}</p>
        </div>
        <p className="mt-3 text-sm text-[#ababab]">
          Stok dikurangi dan saldo dikembalikan. Nota dan buktinya tidak bisa dipulihkan.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={isDeleting}
            className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isDeleting}
            className="rounded-lg bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isDeleting ? "Menghapus..." : "Hapus"}
          </button>
        </div>
      </div>
    </div>
  );
};

export default PurchaseNotaDeleteDialog;
