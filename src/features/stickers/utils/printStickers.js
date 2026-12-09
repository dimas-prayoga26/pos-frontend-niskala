// Prints the stickers from a hidden frame on this page: no popup, and on a
// station whose Chrome runs with --kiosk-printing straight to its default
// printer (the label printer) without a dialog. On Android with a receipt
// paper size (tes) they go to Thermer instead. The receipt keeps its own
// printing (components/invoice), untouched.
import { enqueueSnackbar } from "notistack";
import { createThermalPrintUrl } from "../../../https";
import { isAndroidDevice, openBluetoothPrintApp } from "../../../utils/printReceipt";
import { buildStickerPrintHtml } from "./stickerPrintHtml";
import { buildThermerStickerEntries } from "./thermerStickers";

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

// true once the print job was handed to the browser or Thermer; throws with a
// message when Thermer's link could not be made.
export const printStickers = (stickers, { size, orderId } = {}) => {
  if (!stickers.length) return Promise.resolve(false);
  if (printsWithThermer(size)) return printWithThermer(stickers, { size, orderId });
  return printHtmlInFrame(buildStickerPrintHtml(stickers, { size }));
};
