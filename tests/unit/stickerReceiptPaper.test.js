import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import * as receiptPrint from "../../src/utils/printReceipt";
import * as direct from "../../src/features/stickers/utils/directPrint";
import { buildStickerPrintHtml, getStickerSize } from "../../src/features/stickers/utils/stickerPrintHtml";
import { buildThermerStickerEntries } from "../../src/features/stickers/utils/thermerStickers";
import { printStickers } from "../../src/features/stickers/utils/printStickers";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  createThermalPrintUrl: vi.fn(),
  createThermalLabelsUrl: vi.fn(),
}));
vi.mock("../../src/utils/printReceipt", async (importOriginal) => ({
  ...(await importOriginal()),
  isAndroidDevice: vi.fn(),
  openBluetoothPrintApp: vi.fn(() => () => {}),
}));
// No label printer bridge in tests unless one says so.
vi.mock("../../src/features/stickers/utils/directPrint", async (importOriginal) => ({
  ...(await importOriginal()),
  getLabelPrinters: vi.fn(async () => null),
  printStickersDirect: vi.fn(async () => true),
}));

// printStickers asks for the label printer first: let its frame be added.
const waitForFrames = () => new Promise((resolve) => setTimeout(resolve, 0));

const sticker = (number, extra = {}) => ({
  key: `s${number}`,
  customerName: "Budi Santoso Wijayakusuma",
  serviceLabel: "Take Away",
  orderNumber: "#0004",
  dateText: "08/12/26 09:42",
  menuName: "Niskala Coconut Coffee",
  variant: "Ice",
  note: "less sugar, tanpa es batu ya kak",
  number,
  total: 2,
  ...extra,
});

describe("Stiker on receipt paper (tes)", () => {
  beforeEach(() => {
    api.createThermalPrintUrl.mockReset();
    api.createThermalLabelsUrl.mockReset();
    window.localStorage.clear();
    receiptPrint.isAndroidDevice.mockReset();
    receiptPrint.openBluetoothPrintApp.mockClear();
  });

  it("prints the stickers as wide as the receipt one under another on a laptop, cut along a dashed line", () => {
    const html = buildStickerPrintHtml([sticker(1), sticker(2)], { size: getStickerSize("struk58") });

    expect(html).toContain("@page { size: 58mm auto; margin: 0; }");
    // As wide as the receipt's text, growing with what it holds.
    expect(html).toContain("width: 46mm;");
    expect(html).toMatch(/\.sticker \{ border: 0\.3mm dashed #000[^}]*break-after: auto/);
    expect(html).toContain(".sticker { height: auto; min-height: 23mm;");
    // Letters big enough to read off a cup, not the label's 6-7 pt.
    expect(html).toContain(".head { font-size: 12pt; }");
    expect(html).toContain(".menu { font-size: 13pt;");

    const wide = buildStickerPrintHtml([sticker(1)], { size: getStickerSize("struk80") });
    expect(wide).toContain("size: 80mm auto");
    expect(wide).toContain("width: 70mm;");
    expect(wide).toContain(".menu { font-size: 19.8pt;");
  });

  it("gives Thermer a sticker as wide as the paper, the menu in double size, then a cut line", () => {
    const entries = buildThermerStickerEntries([sticker(1), sticker(2, { note: "" })], { lineWidth: 32 });
    const lines = entries.map((entry) => entry.content);

    const foot = `${"2 cup".padEnd(18)}08/12/26 09:42`;
    const service = `${"TAKE AWAY".padEnd(27)}#0004`;
    expect(lines.slice(0, 7)).toEqual([
      "Budi Santoso Wijayakusuma    1/2",
      service,
      "Niskala Coconut",
      "Coffee Ice",
      "* less sugar, tanpa es batu ya",
      "kak",
      foot,
    ]);
    lines.slice(0, 7).forEach((line) => expect(line.length).toBeLessThanOrEqual(32));
    expect(lines[7]).toBe("- ".repeat(16).trimEnd());
    expect(entries[0]).toMatchObject({ type: 0, bold: 1, align: 0, format: 0 });
    // A double size character takes two: 16 to a line.
    expect(entries[2]).toMatchObject({ bold: 1, format: 2 });
    expect(entries[4].format).toBe(0);
    // The second sticker has no catatan line.
    expect(lines.slice(9, 14)).toEqual(["Budi Santoso Wijayakusuma    2/2", service, "Niskala Coconut", "Coffee Ice", foot]);
    // A long name is cut to leave room for the number.
    expect(buildThermerStickerEntries([sticker(1, { customerName: "Budi Santoso Wijayakusuma Pratama" })])[0].content).toBe(
      "Budi Santoso Wijayakusuma Pr 1/2"
    );
    expect(buildThermerStickerEntries([sticker(1)], { lineWidth: 48 }).at(-2).content).toBe("- ".repeat(24).trimEnd());
  });

  it("prints 38 × 19 and 19 × 38 at their real size on 58 mm receipt paper", () => {
    const landscape = buildStickerPrintHtml([sticker(1), sticker(2)], { size: getStickerSize("struk58-38x19") });
    expect(landscape).toContain("@page { size: 58mm auto; margin: 0; }");
    expect(landscape).toContain("width: 38mm; height: 19mm;");
    expect(landscape).toContain("border: 0.3mm dashed #000");
    // The label's own letters, not the bigger receipt paper ones.
    expect(landscape).toContain(".menu { font-size: 7.2pt;");
    expect(landscape).not.toContain("height: auto");

    const portrait = buildStickerPrintHtml([sticker(1)], { size: getStickerSize("struk58-19x38") });
    expect(portrait).toContain("width: 19mm; height: 38mm;");
    expect(portrait).toContain(".row { flex-direction: column;");
    expect(portrait).toContain("size: 58mm auto");
  });

  it("gives Thermer a 38 × 19 sticker 25 characters wide, and a 19 × 38 one 12 wide, a thing per line", () => {
    const landscape = buildThermerStickerEntries([sticker(1)], { lineWidth: 32, size: getStickerSize("struk58-38x19") });
    expect(landscape.map((entry) => entry.content)).toEqual([
      "Budi Santoso Wijayaku 1/2",
      `${"TAKE AWAY".padEnd(20)}#0004`,
      "Niskala Coconut Coffee",
      "Ice",
      "* less sugar, tanpa es",
      `${"2 cup".padEnd(11)}08/12/26 09:42`,
      "- ".repeat(16).trimEnd(),
      " ",
    ]);
    expect(landscape.every((entry) => entry.format === 0)).toBe(true);

    const portrait = buildThermerStickerEntries([sticker(1)], { lineWidth: 32, size: getStickerSize("struk58-19x38") });
    expect(portrait.map((entry) => entry.content).slice(0, -2)).toEqual([
      "1/2",
      "Budi Santoso",
      "TAKE AWAY",
      "#0004",
      "Niskala",
      "Coconut",
      "* less",
      "2 cup",
      "08/12/26",
      "09:42",
    ]);
  });

  it("refuses more stickers than one Thermer print link holds", () => {
    const many = Array.from({ length: 30 }, (_, index) => sticker(index + 1));
    expect(() => buildThermerStickerEntries(many)).toThrow(/Terlalu banyak stiker/);
  });

  it("never sends stickers to Thermer: a phone prints over Bluetooth or says why not, a laptop keeps its own", async () => {
    receiptPrint.isAndroidDevice.mockReturnValue(true);
    window.localStorage.setItem("pos.stickerStation.printer", "dialog");
    // No https here: Bluetooth cannot be used.
    await expect(printStickers([sticker(1)], { size: getStickerSize("struk58") })).rejects.toThrow("butuh alamat https");
    window.localStorage.clear();
    receiptPrint.isAndroidDevice.mockReturnValue(false);
    printStickers([sticker(1)], { size: getStickerSize("struk58"), orderId: 4 });

    await waitForFrames();
    expect(api.createThermalPrintUrl).not.toHaveBeenCalled();
    expect(api.createThermalLabelsUrl).not.toHaveBeenCalled();
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
  });

  describe("straight to the label printer", () => {
    beforeEach(() => {
      window.localStorage.clear();
      receiptPrint.isAndroidDevice.mockReturnValue(false);
      direct.getLabelPrinters.mockReset();
      direct.getLabelPrinters.mockResolvedValue(null);
      direct.printStickersDirect.mockReset();
      direct.printStickersDirect.mockResolvedValue(true);
    });

    it("sends label sizes to the bridge's label printer, without a print dialog", async () => {
      direct.getLabelPrinters.mockResolvedValue(["POS-58", "EP807 Label"]);
      const size = { ...getStickerSize("label-40x30"), offsetX: -4.5 };

      await expect(printStickers([sticker(1)], { size })).resolves.toBe(true);

      expect(direct.printStickersDirect).toHaveBeenCalledWith([sticker(1)], { size, printer: "EP807 Label" });
      expect(document.querySelector("iframe")).toBeNull();
    });

    it("uses the printer picked in Pengaturan, or the dialog when that is picked", async () => {
      window.localStorage.setItem("pos.stickerStation.printer", "Label Bar");
      await printStickers([sticker(1)], { size: getStickerSize("label-40x30") });
      expect(direct.printStickersDirect.mock.calls[0][1].printer).toBe("Label Bar");
      expect(direct.getLabelPrinters).not.toHaveBeenCalled();

      window.localStorage.setItem("pos.stickerStation.printer", "dialog");
      direct.getLabelPrinters.mockResolvedValue(["EP807 Label"]);
      printStickers([sticker(1)], { size: getStickerSize("label-40x30") });
      await waitForFrames();
      expect(direct.printStickersDirect).toHaveBeenCalledTimes(1);
      expect(document.querySelector("iframe")).not.toBeNull();
      document.querySelectorAll("iframe").forEach((frame) => frame.remove());
    });

    it("never turns a wide label over two labels in Chrome's dialog: it says why it did not print", async () => {
      const size = getStickerSize("label-40x30");
      await expect(printStickers([sticker(1)], { size })).rejects.toThrow(direct.LABEL_BRIDGE_OFF);

      direct.getLabelPrinters.mockResolvedValue(["POS-58"]);
      await expect(printStickers([sticker(1)], { size })).rejects.toThrow("Printer label tidak ditemukan");

      expect(direct.printStickersDirect).not.toHaveBeenCalled();
      expect(document.querySelector("iframe")).toBeNull();
    });

    it("falls back to the print dialog for a tall label, and never sends receipt paper to the bridge", async () => {
      printStickers([sticker(1)], { size: getStickerSize("19x38") });
      await waitForFrames();
      expect(direct.printStickersDirect).not.toHaveBeenCalled();
      expect(document.querySelector("iframe")).not.toBeNull();
      document.querySelectorAll("iframe").forEach((frame) => frame.remove());

      window.localStorage.setItem("pos.stickerStation.printer", "EP807 Label");
      printStickers([sticker(1)], { size: getStickerSize("struk58") });
      await waitForFrames();
      expect(direct.printStickersDirect).not.toHaveBeenCalled();
      document.querySelectorAll("iframe").forEach((frame) => frame.remove());
    });
  });
});
