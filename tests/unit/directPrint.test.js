import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LABEL_PRINTER_URL,
  findLabelPrinter,
  getLabelPrinters,
  printStickersDirect,
} from "../../src/features/stickers/utils/directPrint";
import { getStickerSize } from "../../src/features/stickers/utils/stickerPrintHtml";

// Drawing needs a real browser; here the label bytes are given.
vi.mock("../../src/features/stickers/utils/stickerTspl", () => ({
  buildStickerTspl: vi.fn(async () => new Uint8Array([1, 2, 3])),
}));

const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });

describe("label printer bridge", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists the bridge's printers, or null when it does not run here", async () => {
    fetch.mockResolvedValueOnce(reply(200, { ok: true, printers: ["POS-58", "EP807 Label"] }));
    await expect(getLabelPrinters()).resolves.toEqual(["POS-58", "EP807 Label"]);
    expect(fetch.mock.calls[0][0]).toBe(`${LABEL_PRINTER_URL}/status`);

    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(getLabelPrinters()).resolves.toBeNull();

    expect(findLabelPrinter(["POS-58", "EP807 Label"])).toBe("EP807 Label");
    expect(findLabelPrinter(["POS-58"])).toBe("");
  });

  it("posts the stickers' label bytes to the chosen printer", async () => {
    fetch.mockResolvedValueOnce(reply(200, { ok: true, bytes: 3 }));
    const size = getStickerSize("label-40x30");

    await expect(printStickersDirect([{ key: "a" }], { size, printer: "EP807 Label" })).resolves.toBe(true);

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${LABEL_PRINTER_URL}/print?printer=EP807%20Label`);
    expect(options).toMatchObject({ method: "POST", headers: { "Content-Type": "application/octet-stream" } });
    expect([...options.body]).toEqual([1, 2, 3]);
  });

  it("says what went wrong when the bridge is off or the printer refuses", async () => {
    const job = [[{ key: "a" }], { size: getStickerSize("label-40x30"), printer: "EP807 Label" }];

    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(printStickersDirect(...job)).rejects.toThrow(/belum jalan/);

    fetch.mockResolvedValueOnce(reply(502, { ok: false, message: "printer 'EP807 Label' refused the job (error 1801)" }));
    await expect(printStickersDirect(...job)).rejects.toThrow(/refused the job/);
  });
});
