// Cup stickers in a label printer's own language (TSPL), for printing without
// Chrome's print dialog: that dialog hands a label driver its paper short side
// across, so a 40 × 30 label prints as 30 × 40 (narrow, a blank label after
// each). Each sticker is drawn from the print page's own markup and styles,
// made black and white at the printer's 203 dpi, and sent as one label.
import { buildStickerSvg } from "./stickerPrintHtml";

export const DOTS_PER_MM = 8;
// Lighter than this prints white: thin text stays whole, the grey edges go.
const BLACK_BELOW = 150;
// The gap between two labels on the roll (mm), found by the printer's sensor.
const LABEL_GAP_MM = 2;

const encoder = new TextEncoder();

const concatBytes = (parts) => {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  parts.forEach((part) => {
    out.set(part, at);
    at += part.length;
  });
  return out;
};

// Whether a pixel (its RGBA at i) prints a black dot.
export const isBlackDot = (data, i) => {
  const alpha = data[i + 3] / 255;
  const light = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) * alpha + 255 * (1 - alpha);
  return light < BLACK_BELOW;
};

// RGBA pixels → TSPL BITMAP rows, 8 dots a byte, a 0 bit printing black.
export const packTsplBitmap = ({ data, width, height }) => {
  const widthBytes = Math.ceil(width / 8);
  const bytes = new Uint8Array(widthBytes * height).fill(0xff);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isBlackDot(data, (y * width + x) * 4)) bytes[y * widthBytes + (x >> 3)] &= ~(0x80 >> (x & 7));
    }
  }
  return { widthBytes, height, bytes };
};

// One label: its size and gap, the printer's usual direction (as its Windows
// driver prints, so Geser cetak means the same both ways), the bitmap.
export const buildTsplLabel = ({ width, height }, bitmap) =>
  concatBytes([
    encoder.encode(
      `SIZE ${width} mm,${height} mm\r\nGAP ${LABEL_GAP_MM} mm,0 mm\r\nDIRECTION 0,0\r\nREFERENCE 0,0\r\nCLS\r\n` +
        `BITMAP 0,0,${bitmap.widthBytes},${bitmap.height},0,`
    ),
    bitmap.bytes,
    encoder.encode("\r\nPRINT 1,1\r\n"),
  ]);

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Stiker gagal digambar."));
    image.src = src;
  });

// A sticker's pixels at the printer's dots, on white.
export const renderStickerPixels = async (sticker, size) => {
  const width = Math.round(size.width * DOTS_PER_MM);
  const height = Math.round(size.height * DOTS_PER_MM);
  const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(buildStickerSvg(sticker, size))}`);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height);
};

// Every sticker as one label of the size, ready for the printer.
export const buildStickerTspl = async (stickers, size) => {
  const labels = [];
  for (const sticker of stickers) {
    labels.push(buildTsplLabel(size, packTsplBitmap(await renderStickerPixels(sticker, size))));
  }
  return concatBytes(labels);
};
