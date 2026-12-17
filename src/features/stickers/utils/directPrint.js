// Stickers straight to a label printer through the label printer bridge on
// this computer (tools/label-printer/label-printer.ps1 on 127.0.0.1:9180):
// no print dialog, the label's own size, one sticker per label.
import { buildStickerTspl } from "./stickerTspl";

export const LABEL_PRINTER_URL = "http://127.0.0.1:9180";
export const LABEL_BRIDGE_OFF = "Program printer label di komputer ini belum jalan.";
const STATUS_TIMEOUT_MS = 1500;
const PRINT_TIMEOUT_MS = 15000;

const fetchWithTimeout = async (url, options, timeoutMs) => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
};

// The printers the bridge can print to, or null when it is not running here.
export const getLabelPrinters = async () => {
  try {
    const response = await fetchWithTimeout(`${LABEL_PRINTER_URL}/status`, {}, STATUS_TIMEOUT_MS);
    const result = await response.json();
    return response.ok && result.ok ? result.printers || [] : null;
  } catch {
    return null;
  }
};

// The label printer to use when none was picked: the one called "... Label".
export const findLabelPrinter = (printers = []) => printers.find((name) => /label/i.test(name)) || "";

// true once the printer took the stickers; throws with what went wrong.
export const printStickersDirect = async (stickers, { size, printer }) => {
  const body = await buildStickerTspl(stickers, size);
  let response;
  try {
    response = await fetchWithTimeout(
      `${LABEL_PRINTER_URL}/print?printer=${encodeURIComponent(printer)}`,
      { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body },
      PRINT_TIMEOUT_MS
    );
  } catch {
    throw new Error(LABEL_BRIDGE_OFF);
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.ok) throw new Error(result.message || "Printer label menolak cetakan.");
  return true;
};
