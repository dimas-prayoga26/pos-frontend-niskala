// The label size this device prints the stickers at (Pengaturan → Stiker).
// The key keeps its old name so a device keeps the size it had.
import { DEFAULT_STICKER_SIZE, getStickerSize } from "./stickerPrintHtml";

const SIZE_KEY = "pos.stickerStation.size";

export const readStickerSize = () => {
  try {
    return getStickerSize(window.localStorage.getItem(SIZE_KEY) || DEFAULT_STICKER_SIZE.id);
  } catch {
    return DEFAULT_STICKER_SIZE;
  }
};

export const saveStickerSize = (id) => {
  try {
    window.localStorage.setItem(SIZE_KEY, id);
  } catch {
    // Private mode: kept for this visit only.
  }
};
