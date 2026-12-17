import { useState } from "react";
import { enqueueSnackbar } from "notistack";
import { MdLabelOutline } from "react-icons/md";
import { useOrderStickerPrinter } from "../hooks/useOrderStickerPrinter";
import { readStickerSize } from "../utils/stationSettings";

// Cetak Stiker in Order Details: the order's cup stickers on this device's
// label printer (Bluetooth on a phone), at its saved or default size. Beside
// Print, which stays the receipt's.
export default function PrintStickersButton({ order }) {
  const [isPrinting, setIsPrinting] = useState(false);
  const { stickersOf, printOrder, isReady } = useOrderStickerPrinter();
  const count = isReady ? stickersOf(order).length : 0;

  const handlePrint = async () => {
    if (isPrinting || !count) return;
    const size = readStickerSize();
    setIsPrinting(true);
    try {
      const { printed, error } = await printOrder(order, { size });
      if (!printed) enqueueSnackbar(error || "Stiker gagal dicetak.", { variant: "error" });
    } catch (error) {
      enqueueSnackbar(error?.response?.data?.message || "Stiker tercetak, tapi statusnya gagal disimpan.", {
        variant: "warning",
      });
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePrint}
      disabled={isPrinting || !count}
      title={isReady && !count ? "Tidak ada menu yang pakai stiker" : undefined}
      className="inline-flex items-center gap-2 rounded-lg bg-[#2a2a2a] px-3 py-2 text-sm font-bold text-[#f5f5f5] transition hover:bg-[#333] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <MdLabelOutline size={18} />
      {isPrinting ? "Mencetak..." : `Stiker${count ? ` (${count})` : ""}`}
    </button>
  );
}
