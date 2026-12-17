// Prints the stickers. Label sizes go straight to the label printer when the
// label printer bridge runs on this computer (directPrint). Without it a label
// wider than it is long is not printed (needsLabelPrinter); anything else, or
// Dialog Print, goes from a hidden frame on this page through the print
// dialog. On Android they go straight to the label printer over Bluetooth
// (bluetoothPrint), from the website alone; where Chrome cannot (no https, not
// Chrome), the cashier is told why and nothing is printed.
// The receipt keeps its own printing (components/invoice), untouched.
import { isAndroidDevice } from "../../../utils/printReceipt";
import { buildStickerPrintHtml } from "./stickerPrintHtml";
import { bluetoothUnavailableReason, printStickersBluetooth } from "./bluetoothPrint";
import { LABEL_BRIDGE_OFF, findLabelPrinter, getLabelPrinters, printStickersDirect } from "./directPrint";
import { STICKER_PRINT_DIALOG, readStickerPrinter } from "./stationSettings";

const FRAME_REMOVE_DELAY_MS = 1000;
// When afterprint never comes (some browsers), the job is taken as sent.
const AFTERPRINT_FALLBACK_MS = 2000;
const LOAD_TIMEOUT_MS = 15000;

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

// Whether a size prints right only straight to a label printer: Chrome's dialog
// turns a label wider than it is long (40 × 30) a quarter, so the sticker runs
// over two labels.
export const needsLabelPrinter = (size) =>
  Boolean(size) && !size.roll && size.width > size.height && !isAndroidDevice();

// The label printer to send stickers straight to, "" for the print dialog.
// Throws when the size needs a label printer and none can be reached.
export const resolveStickerPrinter = async (size) => {
  const chosen = readStickerPrinter();
  if (chosen === STICKER_PRINT_DIALOG) return "";
  if (chosen) return chosen;
  const printers = await getLabelPrinters();
  const printer = findLabelPrinter(printers || []);
  if (!printer && needsLabelPrinter(size)) {
    throw new Error(printers ? "Printer label tidak ditemukan di komputer ini." : LABEL_BRIDGE_OFF);
  }
  return printer;
};

// true once the print job was handed to the label printer or the browser;
// throws with a message when it could not be.
export const printStickers = async (stickers, { size } = {}) => {
  if (!stickers.length) return false;
  // Chrome shows its list of Bluetooth printers only right after the tap:
  // before anything is awaited.
  if (isAndroidDevice()) {
    const reason = bluetoothUnavailableReason();
    if (reason) throw new Error(reason);
    return printStickersBluetooth(stickers, { size });
  }
  if (!size?.roll) {
    const printer = await resolveStickerPrinter(size);
    if (printer) return printStickersDirect(stickers, { size, printer });
  }
  return printHtmlInFrame(buildStickerPrintHtml(stickers, { size }));
};
