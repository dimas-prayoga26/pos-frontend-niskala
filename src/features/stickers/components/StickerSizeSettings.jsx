import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { getOrders } from "../../../https";
import { printStickers, printsWithThermer } from "../utils/printStickers";
import { readStickerSize, saveStickerSize } from "../utils/stationSettings";
import { STICKER_SIZES, buildStickerPrintHtml, getStickerSize } from "../utils/stickerPrintHtml";

const SAMPLE_STICKERS = [
  { key: "tes-1", customerName: "Tes Cetak", serviceLabel: "Take Away", orderNumber: "#0000", dateText: "", menuName: "Es Kopi Susu", variant: "Ice", note: "less sugar", number: 1, total: 2 },
  { key: "tes-2", customerName: "Tes Cetak", serviceLabel: "Take Away", orderNumber: "#0000", dateText: "", menuName: "Es Kopi Susu", variant: "Ice", note: "", number: 2, total: 2 },
];

// Pengaturan → Stiker: the label size this device prints at, used by the
// Stiker button in Order Details.
export default function StickerSizeSettings() {
  const queryClient = useQueryClient();
  const [size, setSize] = useState(readStickerSize);
  const [isPrinting, setIsPrinting] = useState(false);
  const previewHtml = useMemo(() => buildStickerPrintHtml(SAMPLE_STICKERS, { size, preview: true }), [size]);

  const changeSize = (id) => {
    saveStickerSize(id);
    setSize(getStickerSize(id));
  };

  const printSample = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      // Thermer's print link needs a saved order: any one will do.
      const orderId = printsWithThermer(size)
        ? (await queryClient.fetchQuery({ queryKey: ["orders"], queryFn: getOrders, staleTime: 60000 }))?.data?.data?.[0]?.id
        : undefined;
      if (!(await printStickers(SAMPLE_STICKERS, { size, orderId }))) {
        enqueueSnackbar("Tes cetak gagal.", { variant: "error" });
      }
    } catch (error) {
      enqueueSnackbar(error?.response?.data?.message || error?.message || "Tes cetak gagal.", { variant: "error" });
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="rounded-lg bg-[#1f1f1f] p-4">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-lg font-bold text-[#f5f5f5]">Ukuran Stiker</h3>
        <div className="flex flex-wrap gap-2">
          <label className="sr-only" htmlFor="sticker-size">
            Ukuran stiker
          </label>
          <select
            id="sticker-size"
            value={size.id}
            onChange={(event) => changeSize(event.target.value)}
            className="rounded-lg bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none"
          >
            {STICKER_SIZES.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={printSample}
            disabled={isPrinting}
            className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3a3a3a] disabled:opacity-60"
          >
            {isPrinting ? "Mencetak..." : "Tes Cetak"}
          </button>
        </div>
      </div>
      <iframe
        title="Preview stiker"
        srcDoc={previewHtml}
        className="h-[260px] w-full max-w-sm rounded-md bg-[#e9e6e1]"
      />
    </div>
  );
}
