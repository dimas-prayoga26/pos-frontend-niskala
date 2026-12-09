// Stiker cup through Thermer (Android, Bluetooth printer) on receipt paper: a
// test before there is a label printer. Text entries in the printer's own
// font, like the receipt's, but its own builder: the receipt is not touched.
import { toPrinterText, wrapText } from "../../../utils/thermerReceipt";

// The print link holds at most this many entries (thermalPrint.store).
export const THERMER_MAX_ENTRIES = 200;

// Thermer's double size (as the receipt's NISKALA): a character takes two.
const FORMAT_DOUBLE = 2;

const textEntry = (content, bold = false, format = 0) => ({ type: 0, content, bold: bold ? 1 : 0, align: 0, format });

// "BUDI SANTOSO          1/2": the left part is cut to leave room for the right.
const leftRight = (left, right, width) => {
  const rightText = toPrinterText(right);
  const leftText = toPrinterText(left).slice(0, Math.max(width - rightText.length - 1, 0));
  return `${leftText}${" ".repeat(Math.max(width - leftText.length - rightText.length, 1))}${rightText}`;
};

const menuText = (sticker) => [sticker.menuName, sticker.variant].filter(Boolean).join(" ");
const lines = (text, width, max, bold = false) => wrapText(text, width).slice(0, max).map((line) => textEntry(line, bold));

// As wide as the paper, the menu in double size (a character takes two).
const wideEntries = (sticker, width) => [
  textEntry(leftRight(sticker.customerName, `${sticker.number}/${sticker.total}`, width), true),
  textEntry(leftRight((sticker.serviceLabel || "-").toUpperCase(), sticker.orderNumber, width)),
  ...wrapText(menuText(sticker), Math.floor(width / 2))
    .slice(0, 2)
    .map((line) => textEntry(line, true, FORMAT_DOUBLE)),
  ...(sticker.note ? lines(`* ${sticker.note}`, width, 2) : []),
  textEntry(leftRight(`${sticker.total} cup`, sticker.dateText, width)),
];

// A label's real size: as many characters as fit its width, in the printer's
// normal size; a tall label (19 × 38) puts each thing on its own line, ~10
// lines of the printer's ~4 mm.
const labelEntries = (sticker, width, stacked) =>
  stacked
    ? [
        textEntry(`${sticker.number}/${sticker.total}`, true),
        ...lines(sticker.customerName, width, 1, true),
        ...lines((sticker.serviceLabel || "-").toUpperCase(), width, 1),
        textEntry(toPrinterText(sticker.orderNumber)),
        ...lines(menuText(sticker), width, 2, true),
        ...(sticker.note ? lines(`* ${sticker.note}`, width, 1) : []),
        textEntry(`${sticker.total} cup`, true),
        ...lines(sticker.dateText, width, 2),
      ]
    : [
        textEntry(leftRight(sticker.customerName, `${sticker.number}/${sticker.total}`, width), true),
        textEntry(leftRight((sticker.serviceLabel || "-").toUpperCase(), sticker.orderNumber, width)),
        ...lines(menuText(sticker), width, 2, true),
        ...(sticker.note ? lines(`* ${sticker.note}`, width, 1) : []),
        textEntry(leftRight(`${sticker.total} cup`, sticker.dateText, width)),
      ];

// The printer's characters are 1.5 mm wide (32 on the 48 mm a 58 mm printer prints on).
const CHARACTER_MM = 1.5;

// Every sticker, each closed by a dashed line as wide as the paper to cut along.
// size.actual (38 × 19 / 19 × 38 on receipt paper): at the label's real width.
export const buildThermerStickerEntries = (stickers = [], { lineWidth = 32, size } = {}) => {
  const cutLine = textEntry("- ".repeat(Math.floor(lineWidth / 2)).trimEnd());
  const toEntries = size?.actual
    ? (sticker) => labelEntries(sticker, Math.floor(size.width / CHARACTER_MM), size.height > size.width)
    : (sticker) => wideEntries(sticker, lineWidth);
  const entries = stickers.flatMap((sticker) => [...toEntries(sticker), cutLine, textEntry(" ")]);

  if (entries.length > THERMER_MAX_ENTRIES) {
    throw new Error("Terlalu banyak stiker untuk sekali cetak Thermer. Cetak dari laptop.");
  }
  return entries;
};
