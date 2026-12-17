// Stiker cup as a print document: one page per sticker on the label roll.
// Apart from the receipt (components/invoice), which it does not touch.

// Label sizes the stickers can print on (width × height of one label).
// roll: a test on the receipt printer's paper (58 or 80 mm) instead of a label
// roll: the stickers one under another with a dashed line to cut along.
// - actual: at the label's real size and letters, to see it before buying.
// - otherwise as wide as the receipt's text (46 / 70 mm) with bigger letters;
//   height is then the least a sticker takes.
// lineWidth is that paper's characters per line (Thermer).
export const STICKER_SIZES = [
  { id: "38x19", label: "38 × 19 mm", width: 38, height: 19 },
  { id: "19x38", label: "19 × 38 mm", width: 19, height: 38 },
  { id: "struk58", label: "Kertas struk 58 mm besar (tes)", width: 46, height: 23, roll: 58, lineWidth: 32 },
  { id: "struk58-38x19", label: "38 × 19 mm di kertas struk 58 (tes)", width: 38, height: 19, roll: 58, lineWidth: 32, actual: true },
  { id: "struk58-19x38", label: "19 × 38 mm di kertas struk 58 (tes)", width: 19, height: 38, roll: 58, lineWidth: 32, actual: true },
  { id: "struk80", label: "Kertas struk 80 mm besar (tes)", width: 70, height: 35, roll: 80, lineWidth: 48 },
];
export const DEFAULT_STICKER_SIZE = STICKER_SIZES[0];

// Any other label roll, its size typed in Pengaturan → Stiker: "label-40x30"
// (width across the roll × height along it, mm).
export const LABEL_SIZE_LIMITS = { width: { min: 15, max: 110 }, height: { min: 10, max: 150 } };
export const isValidLabelSize = (width, height) =>
  Number.isFinite(width) &&
  Number.isFinite(height) &&
  width >= LABEL_SIZE_LIMITS.width.min &&
  width <= LABEL_SIZE_LIMITS.width.max &&
  height >= LABEL_SIZE_LIMITS.height.min &&
  height <= LABEL_SIZE_LIMITS.height.max;
export const customLabelSizeId = (width, height) => `label-${Number(width)}x${Number(height)}`;

const parseCustomLabelSize = (id) => {
  const match = /^label-(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(String(id || ""));
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!isValidLabelSize(width, height)) return null;
  return { id, label: `${width} × ${height} mm`, width, height, custom: true };
};

// How far the printer lands from the label, made up for by moving the
// sticker's content (mm, + to the right): a narrow roll off the middle of a
// wide printer. The page stays the label's size.
export const STICKER_OFFSET_LIMIT = 10;
export const clampStickerOffset = (value) => {
  const offset = Number(value);
  if (!Number.isFinite(offset)) return 0;
  return Math.max(-STICKER_OFFSET_LIMIT, Math.min(STICKER_OFFSET_LIMIT, Math.round(offset * 2) / 2));
};

export const getStickerSize = (id) =>
  STICKER_SIZES.find((size) => size.id === id) || parseCustomLabelSize(id) || DEFAULT_STICKER_SIZE;

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const stickerMarkup = (sticker) => `
  <section class="sticker">
    <div class="row head"><span class="name">${escapeHtml(sticker.customerName)}</span><span class="number">${sticker.number}/${sticker.total}</span></div>
    <div class="row sub"><span class="service">${escapeHtml(sticker.serviceLabel || "-")}</span><span>${escapeHtml(sticker.orderNumber)}</span></div>
    <div class="body">
      <div class="menu">${escapeHtml([sticker.menuName, sticker.variant].filter(Boolean).join(" "))}</div>
      <div class="note">${sticker.note ? `* ${escapeHtml(sticker.note)}` : "(Tidak ada catatan)"}</div>
    </div>
    <div class="row foot"><span class="count">${sticker.total} cup</span><span>${escapeHtml(sticker.dateText)}</span></div>
  </section>`;

// The stickers' styles at a size. `.sticker-root` stands for the body where a
// sticker is drawn on its own (straight to a label printer, stickerTspl).
// preview: shows the labels on screen, enlarged and outlined (Stiker page).
const buildStickerCss = (size, { preview = false } = {}) => {
  const { width, height, roll, actual, custom } = size;
  const offset = roll ? 0 : clampStickerOffset(size.offsetX);
  // The label's own sides, then the content moved by the offset: one side
  // grows, the other shrinks down to the page's edge (the printer cannot
  // reach that strip of the label anyway).
  const side = custom ? 2 : 1.2;
  const mm = (value) => `${Number(Math.max(0, value).toFixed(1))}mm`;
  // A tall label is too narrow for two things on a line: they stack.
  const isPortrait = height > width;
  // Receipt paper: letters for a 46 mm sticker, grown with a wider one.
  const pt = (value) => `${Number(((value * width) / 46).toFixed(1))}pt`;
  // A label bigger than 38 × 19 (19 × 38 when tall) gets letters as much
  // bigger, up to twice.
  const base = isPortrait ? { width: 19, height: 38 } : { width: 38, height: 19 };
  const scale = roll ? 1 : Math.min(2, Math.max(1, Math.min(width / base.width, height / base.height)));
  const fs = (value) => `${Number((value * scale).toFixed(1))}pt`;
  // On screen a sticker (and the page's 2 mm around it) fills ~300 px, laid
  // out as it prints: the Stiker page's preview column.
  const previewZoom = Number(Math.min(3, 300 / (((width + 4) * 96) / 25.4)).toFixed(2));

  return `
  ${
    // A label is printed through "Print using system dialog": Chrome's own
    // dialog hands a label driver its paper short side across (40x30 becomes
    // 30 × 40 mm), so the printer feeds 40 mm per 30 mm label. The system
    // dialog keeps the driver's 40x30, and this page then lands 1:1 on it.
    `@page { size: ${roll ? `${roll}mm auto` : `${width}mm ${height}mm`}; margin: 0; }`
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body, .sticker-root { background: #fff; color: #000; }
  body, .sticker-root { font-family: Arial, Helvetica, sans-serif; font-size: ${fs(6.5)}; line-height: 1.15; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sticker { width: ${width}mm; height: ${height}mm; padding: 0.8mm 1.2mm; display: flex; flex-direction: column; overflow: hidden; break-after: page; page-break-after: always; }
  .sticker:last-child { break-after: auto; page-break-after: auto; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 1mm; white-space: nowrap; }
  .row > span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .head { font-size: ${fs(7)}; font-weight: 700; }
  .sub { font-size: ${fs(5.8)}; }
  .service { font-weight: 700; text-transform: uppercase; }
  .body { flex: 1; min-height: 0; overflow: hidden; margin-top: 0.3mm; }
  .menu { font-size: ${fs(7.2)}; font-weight: 700; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .note { font-style: italic; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .foot { font-size: ${fs(5.5)}; }
  .count { font-weight: 700; }
  ${
    roll
      ? `body { padding-top: 2mm; }
  .sticker { border: 0.3mm dashed #000; margin-bottom: 3mm; break-inside: avoid; page-break-inside: avoid; break-after: auto; page-break-after: auto; }`
      : ""
  }
  ${
    roll && !actual
      ? `body { font-size: ${pt(9)}; font-weight: 700; line-height: 1.2; }
  .sticker { height: auto; min-height: ${height}mm; padding: 1.5mm 2mm; }
  .head { font-size: ${pt(12)}; }
  .sub, .foot { font-size: ${pt(9)}; }
  .menu { font-size: ${pt(13)}; margin-top: 0.5mm; }
  .note { font-size: ${pt(9)}; font-weight: 600; }
  .foot { margin-top: 0.8mm; }`
      : ""
  }
  ${
    // On the label: as wide as the paper, a hair under its height, so a
    // driver's rounding (29.97 mm) never pushes a sliver onto a blank label.
    roll ? "" : `@media print { .sticker { width: 100%; height: ${Number((height - 0.5).toFixed(1))}mm; } }`
  }
  ${
    // A label roll of its own: away from its rounded corners.
    custom ? `.sticker { padding: 1.5mm 2mm; }` : ""
  }
  ${
    offset
      ? `.sticker { padding-left: ${mm(side + offset)}; padding-right: ${mm(side - offset)}; }`
      : ""
  }
  ${
    isPortrait
      ? `.row { flex-direction: column; align-items: flex-start; gap: 0; white-space: normal; }
  .row > span:first-child { overflow-wrap: anywhere; }
  .number { order: -1; }`
      : ""
  }
  ${
    preview
      ? `@media screen {
    html { zoom: ${previewZoom}; background: #e9e6e1; }
    body { padding: 2mm; background: #e9e6e1; display: flex; flex-wrap: wrap; gap: 2mm; align-items: flex-start; }
    .sticker { flex-shrink: 0; background: #fff; border-radius: 0.8mm; box-shadow: 0 0 0 0.2mm #b9b2a6; }
  }`
      : ""
  }
`;
};

export const buildStickerPrintHtml = (stickers = [], { size = DEFAULT_STICKER_SIZE, preview = false } = {}) => `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Stiker Pesanan</title>
<style>${buildStickerCss(size, { preview })}</style>
</head>
<body>${stickers.map(stickerMarkup).join("")}</body>
</html>`;

// CSS px per mm: an SVG image's own unit.
const PX_PER_MM = 96 / 25.4;

// One sticker as an SVG image of the label's size, laid out by the same
// markup and styles as the print page, to be drawn on a canvas (stickerTspl).
export const buildStickerSvg = (sticker, size = DEFAULT_STICKER_SIZE) => {
  const width = Number((size.width * PX_PER_MM).toFixed(2));
  const height = Number((size.height * PX_PER_MM).toFixed(2));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject x="0" y="0" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" class="sticker-root"><style>${buildStickerCss(size)}</style>${stickerMarkup(sticker)}</div></foreignObject></svg>`;
};
