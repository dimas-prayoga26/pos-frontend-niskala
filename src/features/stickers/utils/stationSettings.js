// The label size this device prints the stickers at, and its Geser cetak: what
// was saved on the device before (the Pengaturan → Stiker page is gone since
// 2026-12-17), else the defaults. The key keeps its old name.
import { isAndroidDevice } from "../../../utils/printReceipt";
import { clampStickerOffset, getStickerSize } from "./stickerPrintHtml";

const SIZE_KEY = "pos.stickerStation.size";
// Geser cetak (mm): where this device's printer lands on the label.
const OFFSET_KEY = "pos.stickerStation.offsetX";
// The EP807's label roll (40 × 30 mm), so the foot sits at the label's bottom,
// and where it prints on that label (over Bluetooth, the bridge and its
// driver alike), for a device that saved nothing.
export const LABEL_STICKER_SIZE = getStickerSize("label-40x30");
const LABEL_OFFSET_MM = -4.5;

// The label printer this device sends stickers straight to (directPrint), or
// STICKER_PRINT_DIALOG for Chrome's print dialog; unset: the bridge's
// "... Label" printer. Android always prints over Bluetooth (androidStickerTarget).
const PRINTER_KEY = "pos.stickerStation.printer";
export const STICKER_PRINT_DIALOG = "dialog";
// Straight over Bluetooth (bluetoothPrint).
export const STICKER_BLUETOOTH = "bluetooth";

const read = (key) => {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

// The size with this device's Geser cetak, as the stickers print. A phone
// prints on its Bluetooth label printer: a receipt paper size saved before
// (Thermer) is the label roll there.
export const readStickerSize = () => {
  const saved = read(SIZE_KEY);
  const size = saved ? getStickerSize(saved) : LABEL_STICKER_SIZE;
  return {
    ...(size.roll && isAndroidDevice() ? LABEL_STICKER_SIZE : size),
    offsetX: readStickerOffset(),
  };
};

export const saveStickerSize = (id) => {
  try {
    window.localStorage.setItem(SIZE_KEY, id);
  } catch {
    // Private mode: kept for this visit only.
  }
};

export const readStickerPrinter = () => read(PRINTER_KEY);

// An Android device prints its labels over Bluetooth only (from the
// website, no Thermer); what was picked before is not used.
export const androidStickerTarget = () => STICKER_BLUETOOTH;

// Geser cetak saved on this device, else the EP807's.
export const readStickerOffset = () => {
  const saved = read(OFFSET_KEY);
  return saved ? clampStickerOffset(saved) : LABEL_OFFSET_MM;
};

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
    window.localStorage.setItem(OFFSET_KEY, String(clampStickerOffset(value)));
  } catch {
    // Private mode: kept for this visit only.
  }
};
