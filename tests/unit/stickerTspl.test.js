import { describe, expect, it } from "vitest";
import { buildTsplLabel, packTsplBitmap } from "../../src/features/stickers/utils/stickerTspl";
import { buildStickerSvg, getStickerSize } from "../../src/features/stickers/utils/stickerPrintHtml";

const BLACK = [0, 0, 0, 255];
const WHITE = [255, 255, 255, 255];
const CLEAR = [0, 0, 0, 0];

const pixels = (width, height, paint) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(paint(x, y), (y * width + x) * 4);
  }
  return { data, width, height };
};

describe("Stiker straight to the label printer (TSPL)", () => {
  it("packs pixels into TSPL bitmap rows, a 0 bit printing black", () => {
    // 10 dots wide: 2 bytes a row; dark dots at (0,0) and (9,1), see-through is paper.
    const bitmap = packTsplBitmap(
      pixels(10, 2, (x, y) => {
        if ((x === 0 && y === 0) || (x === 9 && y === 1)) return BLACK;
        return x === 5 ? CLEAR : WHITE;
      })
    );

    expect(bitmap.widthBytes).toBe(2);
    expect(bitmap.height).toBe(2);
    expect([...bitmap.bytes]).toEqual([0x7f, 0xff, 0xff, 0xbf]);
    // Light grey (anti-aliased edges) stays white, dark grey prints.
    expect([...packTsplBitmap(pixels(8, 1, () => [200, 200, 200, 255])).bytes]).toEqual([0xff]);
    expect([...packTsplBitmap(pixels(8, 1, () => [90, 90, 90, 255])).bytes]).toEqual([0x00]);
  });

  it("makes one label of the label's size, its gap and the driver's direction", () => {
    const label = buildTsplLabel(getStickerSize("label-40x30"), { widthBytes: 1, height: 1, bytes: new Uint8Array([0x00]) });
    const text = new TextDecoder("latin1").decode(label);

    expect(text).toBe(
      "SIZE 40 mm,30 mm\r\nGAP 2 mm,0 mm\r\nDIRECTION 0,0\r\nREFERENCE 0,0\r\nCLS\r\nBITMAP 0,0,1,1,0,\u0000\r\nPRINT 1,1\r\n"
    );
  });

  it("draws a sticker from the print page's own markup, as a well-formed SVG of the label's size", () => {
    const sticker = {
      customerName: "<Budi & Ani>",
      serviceLabel: "Take Away",
      orderNumber: "#0125",
      dateText: "10/12/26 14:45",
      menuName: "Es Kopi Susu",
      variant: "Ice",
      note: "tanpa 'es'",
      number: 1,
      total: 5,
    };
    const svg = buildStickerSvg(sticker, { ...getStickerSize("label-40x30"), offsetX: -4.5 });
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");

    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.documentElement.getAttribute("width")).toBe("151.18");
    expect(doc.documentElement.getAttribute("height")).toBe("113.39");
    expect(doc.documentElement.textContent).toContain("<Budi & Ani>");
    expect(doc.documentElement.textContent).toContain("Es Kopi Susu Ice");
    expect(doc.documentElement.textContent).toContain("* tanpa 'es'");
    expect(svg).toContain("padding-left: 0mm; padding-right: 6.5mm;");
    expect(svg).toContain("body, .sticker-root { font-family: Arial");
  });
});
