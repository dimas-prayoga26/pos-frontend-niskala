// Stiker cup as a print document: one page per sticker on the label roll.
// Apart from the receipt (components/invoice), which it does not touch.

// Label sizes the station can print on (width × height of one label).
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

export const getStickerSize = (id) => STICKER_SIZES.find((size) => size.id === id) || DEFAULT_STICKER_SIZE;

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
      ${sticker.note ? `<div class="note">* ${escapeHtml(sticker.note)}</div>` : ""}
    </div>
    <div class="row foot"><span class="count">${sticker.total} cup</span><span>${escapeHtml(sticker.dateText)}</span></div>
  </section>`;

// preview: shows the labels on screen, enlarged and outlined (Stiker page).
export const buildStickerPrintHtml = (stickers = [], { size = DEFAULT_STICKER_SIZE, preview = false } = {}) => {
  const { width, height, roll, actual } = size;
  // A tall label is too narrow for two things on a line: they stack.
  const isPortrait = height > width;
  // Receipt paper: letters for a 46 mm sticker, grown with a wider one.
  const pt = (value) => `${Number(((value * width) / 46).toFixed(1))}pt`;
  // On screen a sticker (and the page's 2 mm around it) fills ~300 px, laid
  // out as it prints: the Stiker page's preview column.
  const previewZoom = Number(Math.min(3, 300 / (((width + 4) * 96) / 25.4)).toFixed(2));

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Stiker Pesanan</title>
<style>
  @page { size: ${roll ? `${roll}mm auto` : `${width}mm ${height}mm`}; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { background: #fff; color: #000; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 6.5pt; line-height: 1.15; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sticker { width: ${width}mm; height: ${height}mm; padding: 0.8mm 1.2mm; display: flex; flex-direction: column; overflow: hidden; break-after: page; page-break-after: always; }
  .sticker:last-child { break-after: auto; page-break-after: auto; }
  .row { display: flex; justify-content: space-between; align-items: baseline; gap: 1mm; white-space: nowrap; }
  .row > span:first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .head { font-size: 7pt; font-weight: 700; }
  .sub { font-size: 5.8pt; }
  .service { font-weight: 700; text-transform: uppercase; }
  .body { flex: 1; min-height: 0; overflow: hidden; margin-top: 0.3mm; }
  .menu { font-size: 7.2pt; font-weight: 700; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .note { font-style: italic; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .foot { font-size: 5.5pt; }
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
</style>
</head>
<body>${stickers.map(stickerMarkup).join("")}</body>
</html>`;
};
