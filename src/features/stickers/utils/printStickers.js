// Prints the stickers. Label sizes go straight to the label printer when the
// label printer bridge runs on this computer (directPrint); otherwise from a
// hidden frame on this page through the print dialog. On Android with a
// receipt paper size (tes) they go to Thermer instead. The receipt keeps its
// own printing (components/invoice), untouched.
import { enqueueSnackbar } from "notistack";
import { createThermalPrintUrl } from "../../../https";
import { isAndroidDevice, openBluetoothPrintApp } from "../../../utils/printReceipt";
import { buildStickerPrintHtml } from "./stickerPrintHtml";
import { buildThermerStickerEntries } from "./thermerStickers";
import { findLabelPrinter, getLabelPrinters, printStickersDirect } from "./directPrint";
import { STICKER_PRINT_DIALOG, readStickerPrinter } from "./stationSettings";

const FRAME_REMOVE_DELAY_MS = 1000;
// When afterprint never comes (some browsers), the job is taken as sent.
const AFTERPRINT_FALLBACK_MS = 2000;
const LOAD_TIMEOUT_MS = 15000;
const THERMER_FALLBACK_CLEANUP_MS = 3200;

export const printHtmlInFrame = (html) =>
  new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.setAttribute("tabindex", "-1");
    frame.title = "Cetak stiker";
    Object.assign(frame.style, { position: "fixed", right: "0", bottom: "0", width: "0", height: "0", border: "0" });

    let finished = false;
    const finish = (printed) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(loadTimer);
      window.setTimeout(() => frame.remove(), FRAME_REMOVE_DELAY_MS);
      resolve(printed);
    };
    // A frame that never loads is not printed.
    const loadTimer = window.setTimeout(() => finish(false), LOAD_TIMEOUT_MS);

    frame.onload = () => {
      const frameWindow = frame.contentWindow;
      // Only the stickers' document, not the blank one a new frame may load first.
      if (finished || frameWindow?.location?.href !== "about:srcdoc") return;
      window.clearTimeout(loadTimer);
      frameWindow.addEventListener("afterprint", () => finish(true), { once: true });
      try {
        frameWindow.focus();
        // Blocks until the dialog closes where there is one.
        frameWindow.print();
      } catch {
        finish(false);
        return;
      }
      window.setTimeout(() => finish(true), AFTERPRINT_FALLBACK_MS);
    };

    frame.srcdoc = html;
    document.body.appendChild(frame);
  });

// The same short-lived print link the receipt uses (any saved order's id),
// opened in Thermer. Chrome opens Thermer only right after a tap.
const printWithThermer = async (stickers, { size, orderId }) => {
  if (!orderId) throw new Error("Belum ada order untuk tes cetak Thermer.");

  const payload = buildThermerStickerEntries(stickers, { lineWidth: size.lineWidth, size });
  const response = await createThermalPrintUrl({ orderId, payload });
  const responseUrl = response.data?.data?.url;
  if (!responseUrl) throw new Error("URL thermal print gagal dibuat.");

  const cleanupFallback = openBluetoothPrintApp({
    responseUrl,
    onFallback: () =>
      enqueueSnackbar("Thermer belum terbuka. Izinkan pembukaan aplikasi di Chrome, lalu tekan Cetak lagi.", {
        variant: "warning",
      }),
  });
  window.setTimeout(() => cleanupFallback(), THERMER_FALLBACK_CLEANUP_MS);
  return true;
};

// Whether this device prints the stickers through Thermer: Android, on the
// receipt paper sizes.
export const printsWithThermer = (size) => Boolean(size?.roll) && isAndroidDevice();

// The label printer to send stickers straight to, "" for the print dialog.
export const resolveStickerPrinter = async () => {
  const chosen = readStickerPrinter();
  if (chosen === STICKER_PRINT_DIALOG) return "";
  if (chosen) return chosen;
  return findLabelPrinter((await getLabelPrinters()) || []);
};

// true once the print job was handed to the label printer, the browser or
// Thermer; throws with a message when it could not be.
export const printStickers = async (stickers, { size, orderId } = {}) => {
  if (!stickers.length) return false;
  // Thermer opens only right after the tap: before anything is awaited.
  if (printsWithThermer(size)) return printWithThermer(stickers, { size, orderId });
  if (!size?.roll) {
    const printer = await resolveStickerPrinter();
    if (printer) return printStickersDirect(stickers, { size, printer });
  }
  return printHtmlInFrame(buildStickerPrintHtml(stickers, { size }));
};
