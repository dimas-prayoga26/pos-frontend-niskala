// The label size this device prints the stickers at (Pengaturan → Stiker).
// The key keeps its old name so a device keeps the size it had.
import { DEFAULT_STICKER_SIZE, clampStickerOffset, getStickerSize } from "./stickerPrintHtml";

const SIZE_KEY = "pos.stickerStation.size";
// Geser cetak (mm): where this device's printer lands on the label.
const OFFSET_KEY = "pos.stickerStation.offsetX";

// The label printer this device sends stickers straight to (directPrint), or
// STICKER_PRINT_DIALOG for Chrome's print dialog; unset: the bridge's
// "... Label" printer when it runs here.
const PRINTER_KEY = "pos.stickerStation.printer";
export const STICKER_PRINT_DIALOG = "dialog";

const read = (key) => {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

export const readStickerOffset = () => clampStickerOffset(read(OFFSET_KEY));

// The size with this device's Geser cetak, as the stickers print.
export const readStickerSize = () => ({
  ...getStickerSize(read(SIZE_KEY) || DEFAULT_STICKER_SIZE.id),
  offsetX: readStickerOffset(),
});

export const saveStickerSize = (id) => {
  try {
    window.localStorage.setItem(SIZE_KEY, id);
  } catch {
    // Private mode: kept for this visit only.
  }
};

export const readStickerPrinter = () => read(PRINTER_KEY);

export const saveStickerPrinter = (value) => {
  try {
    if (value) window.localStorage.setItem(PRINTER_KEY, value);
    else window.localStorage.removeItem(PRINTER_KEY);
  } catch {
    // Private mode: kept for this visit only.
  }
};

export const saveStickerOffset = (value) => {
  try {
    const offset = clampStickerOffset(value);
    if (offset) window.localStorage.setItem(OFFSET_KEY, String(offset));
    else window.localStorage.removeItem(OFFSET_KEY);
  } catch {
    // Private mode: kept for this visit only.
  }
};
