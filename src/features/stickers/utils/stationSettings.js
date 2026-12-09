// What this device remembers of the Stiker page: the label size and, while
// Cetak otomatis is on, since when (orders made before it are not printed).
import { DEFAULT_STICKER_SIZE, getStickerSize } from "./stickerPrintHtml";

const SIZE_KEY = "pos.stickerStation.size";
const AUTO_SINCE_KEY = "pos.stickerStation.autoSince";

const read = (key) => {
  try {
    return window.localStorage.getItem(key) || "";
  } catch {
    return "";
  }
};

const write = (key, value) => {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // Private mode: kept for this visit only.
  }
};

export const readStickerSize = () => getStickerSize(read(SIZE_KEY) || DEFAULT_STICKER_SIZE.id);
export const saveStickerSize = (id) => write(SIZE_KEY, id);

export const readAutoPrintSince = () => read(AUTO_SINCE_KEY);
export const saveAutoPrintSince = (value) => write(AUTO_SINCE_KEY, value);
