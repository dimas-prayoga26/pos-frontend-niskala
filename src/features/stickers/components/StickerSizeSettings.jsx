import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { getOrders } from "../../../https";
import { findLabelPrinter, getLabelPrinters } from "../utils/directPrint";
import { printStickers, printsWithThermer } from "../utils/printStickers";
import {
  STICKER_PRINT_DIALOG,
  readStickerPrinter,
  readStickerSize,
  saveStickerOffset,
  saveStickerPrinter,
  saveStickerSize,
} from "../utils/stationSettings";
import {
  STICKER_OFFSET_LIMIT,
  STICKER_SIZES,
  buildStickerPrintHtml,
  clampStickerOffset,
  customLabelSizeId,
  getStickerSize,
  isValidLabelSize,
} from "../utils/stickerPrintHtml";

const CUSTOM = "custom";
// What "Ukuran label lain" starts at: a common one-column label roll.
const DEFAULT_CUSTOM = { width: "40", height: "30" };

const SAMPLE_STICKERS = [
  { key: "tes-1", customerName: "Tes Cetak", serviceLabel: "Take Away", orderNumber: "#0000", dateText: "", menuName: "Es Kopi Susu", variant: "Ice", note: "less sugar", number: 1, total: 2 },
  { key: "tes-2", customerName: "Tes Cetak", serviceLabel: "Take Away", orderNumber: "#0000", dateText: "", menuName: "Es Kopi Susu", variant: "Ice", note: "", number: 2, total: 2 },
];

// Pengaturan → Stiker: the label size this device prints at, used by the
// Stiker button in Order Details.
export default function StickerSizeSettings() {
  const queryClient = useQueryClient();
  const [size, setSize] = useState(readStickerSize);
  // The label roll's own size as typed (mm), saved once it is a real one.
  const [customDraft, setCustomDraft] = useState(() =>
    size.custom ? { width: String(size.width), height: String(size.height) } : DEFAULT_CUSTOM
  );
  const [isCustom, setIsCustom] = useState(Boolean(size.custom));
  const [isPrinting, setIsPrinting] = useState(false);
  // Geser cetak as typed (mm, + to the right).
  const [offsetDraft, setOffsetDraft] = useState(() => (size.offsetX ? String(size.offsetX) : "0"));
  const previewHtml = useMemo(() => buildStickerPrintHtml(SAMPLE_STICKERS, { size, preview: true }), [size]);
  const isCustomValid = isValidLabelSize(Number(customDraft.width), Number(customDraft.height));
  // The printers the label printer bridge on this computer offers (null: not
  // running here), and the one picked; unpicked, its "... Label" printer.
  const [printers, setPrinters] = useState(null);
  const [printer, setPrinter] = useState(readStickerPrinter);
  const shownPrinter = printer || findLabelPrinter(printers || []) || STICKER_PRINT_DIALOG;
  const printerOptions = [
    ...new Set([...(printers || []), ...(printer && printer !== STICKER_PRINT_DIALOG ? [printer] : [])]),
  ];

  useEffect(() => {
    let active = true;
    getLabelPrinters().then((list) => {
      if (active) setPrinters(list);
    });
    return () => {
      active = false;
    };
  }, []);

  const changePrinter = (value) => {
    setPrinter(value);
    saveStickerPrinter(value);
  };

  const applySize = (id) => {
    saveStickerSize(id);
    setSize((previous) => ({ ...getStickerSize(id), offsetX: previous.offsetX }));
  };

  const changeOffset = (value) => {
    setOffsetDraft(value);
    const offsetX = clampStickerOffset(value);
    saveStickerOffset(offsetX);
    setSize((previous) => ({ ...previous, offsetX }));
  };

  const changeSize = (id) => {
    setIsCustom(id === CUSTOM);
    if (id !== CUSTOM) {
      applySize(id);
      return;
    }
    if (isValidLabelSize(Number(customDraft.width), Number(customDraft.height))) {
      applySize(customLabelSizeId(customDraft.width, customDraft.height));
    }
  };

  const changeCustom = (field, value) => {
    const next = { ...customDraft, [field]: value };
    setCustomDraft(next);
    if (isValidLabelSize(Number(next.width), Number(next.height))) {
      applySize(customLabelSizeId(next.width, next.height));
    }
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
            value={isCustom ? CUSTOM : size.id}
            onChange={(event) => changeSize(event.target.value)}
            className="rounded-lg bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none"
          >
            {STICKER_SIZES.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
            <option value={CUSTOM}>Ukuran label lain</option>
          </select>
          {isCustom && (
            <div className="flex items-center gap-1.5 text-sm text-[#ababab]">
              {[
                ["width", "Lebar label (mm)", "Lebar"],
                ["height", "Tinggi label (mm)", "Tinggi"],
              ].map(([field, label, placeholder], index) => (
                <span key={field} className="flex items-center gap-1.5">
                  {index > 0 && <span>×</span>}
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    step="0.5"
                    value={customDraft[field]}
                    onChange={(event) => changeCustom(field, event.target.value)}
                    aria-label={label}
                    aria-invalid={!isCustomValid}
                    placeholder={placeholder}
                    className={`w-16 rounded-lg bg-[#262626] px-2 py-2 text-[#f5f5f5] outline-none ${
                      isCustomValid ? "" : "ring-1 ring-red-400"
                    }`.trim()}
                  />
                </span>
              ))}
              <span>mm</span>
            </div>
          )}
          {!size.roll && (
            <select
              aria-label="Cetak ke"
              value={shownPrinter}
              onChange={(event) => changePrinter(event.target.value)}
              className="rounded-lg bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none"
            >
              <option value={STICKER_PRINT_DIALOG}>Dialog Print</option>
              {printerOptions.map((name) => (
                <option key={name} value={name}>
                  {printers?.includes(name) ? name : `${name} (tidak tersambung)`}
                </option>
              ))}
            </select>
          )}
          {!size.roll && (
            <label
              className="flex items-center gap-1.5 text-sm text-[#ababab]"
              title="Kalau tulisan terpotong di kiri isi plus, di kanan isi minus"
            >
              Geser
              <input
                type="number"
                inputMode="decimal"
                min={-STICKER_OFFSET_LIMIT}
                max={STICKER_OFFSET_LIMIT}
                step="0.5"
                value={offsetDraft}
                onChange={(event) => changeOffset(event.target.value)}
                aria-label="Geser cetak (mm)"
                className="w-16 rounded-lg bg-[#262626] px-2 py-2 text-[#f5f5f5] outline-none"
              />
              mm
            </label>
          )}
          <button
            type="button"
            onClick={printSample}
            disabled={isPrinting || (isCustom && !isCustomValid)}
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
