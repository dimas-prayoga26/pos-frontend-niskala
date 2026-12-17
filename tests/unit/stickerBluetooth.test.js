import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as receiptPrint from "../../src/utils/printReceipt";
import { getStickerSize } from "../../src/features/stickers/utils/stickerPrintHtml";

vi.mock("../../src/utils/printReceipt", async (importOriginal) => ({
  ...(await importOriginal()),
  isAndroidDevice: vi.fn(() => true),
  openBluetoothPrintApp: vi.fn(() => () => {}),
}));
// Drawing needs a real canvas, which tests do not have.
const LABELS = Uint8Array.from({ length: 250 }, (_, index) => index);
vi.mock("../../src/features/stickers/utils/stickerTspl", async (importOriginal) => ({
  ...(await importOriginal()),
  buildStickerTspl: vi.fn(async () => LABELS),
}));

const size = { ...getStickerSize("label-40x30"), offsetX: -4.5 };
const stickers = [{ number: 1 }, { number: 2 }];

const fakePrinter = ({ write = async () => {} } = {}) => {
  const written = [];
  const characteristic = {
    writeValueWithResponse: vi.fn(async (piece) => {
      await write();
      written.push(...piece);
    }),
  };
  const service = { getCharacteristic: vi.fn(async () => characteristic) };
  const gatt = {
    connect: vi.fn(async () => ({ getPrimaryService: vi.fn(async () => service) })),
    disconnect: vi.fn(),
  };
  return { device: { name: "RPP02", gatt }, characteristic, written };
};

describe("Stiker over Bluetooth", () => {
  let requestDevice;
  let print;

  beforeEach(async () => {
    window.localStorage.clear();
    receiptPrint.isAndroidDevice.mockReturnValue(true);
    requestDevice = vi.fn();
    vi.stubGlobal("isSecureContext", true);
    Object.defineProperty(navigator, "bluetooth", { configurable: true, value: { requestDevice } });
    // The picked printer is kept in the module: a new one for every test.
    vi.resetModules();
    print = await import("../../src/features/stickers/utils/printStickers");
  });

  afterEach(() => {
    delete navigator.bluetooth;
    vi.unstubAllGlobals();
  });

  it("sends the laptop's labels in small pieces, and asks for the printer only once", async () => {
    const { device, characteristic, written } = fakePrinter();
    requestDevice.mockResolvedValue(device);

    await expect(print.printStickers(stickers, { size })).resolves.toBe(true);
    expect(written).toEqual([...LABELS]);
    expect(characteristic.writeValueWithResponse).toHaveBeenCalledTimes(3);
    expect(device.gatt.disconnect).toHaveBeenCalledTimes(1);

    await print.printStickers(stickers, { size });
    expect(requestDevice).toHaveBeenCalledTimes(1);
    expect(receiptPrint.openBluetoothPrintApp).not.toHaveBeenCalled();
  });

  it("says so when no printer was picked or it cannot be reached, then asks for it again", async () => {
    requestDevice.mockRejectedValueOnce(new Error("User cancelled"));
    await expect(print.printStickers(stickers, { size })).rejects.toThrow("Printer Bluetooth belum dipilih.");

    const broken = fakePrinter({ write: () => Promise.reject(new Error("GATT")) });
    requestDevice.mockResolvedValueOnce(broken.device);
    await expect(print.printStickers(stickers, { size })).rejects.toThrow("Printer Bluetooth tidak tersambung.");
    expect(broken.device.gatt.disconnect).toHaveBeenCalled();

    requestDevice.mockResolvedValueOnce(fakePrinter().device);
    await expect(print.printStickers(stickers, { size })).resolves.toBe(true);
    expect(requestDevice).toHaveBeenCalledTimes(3);
  });

  it("prints a phone's stickers over Bluetooth alone, even where Thermer was picked before", async () => {
    window.localStorage.setItem("pos.stickerStation.printer", "thermer-label");
    requestDevice.mockResolvedValue(fakePrinter().device);
    await expect(print.printStickers(stickers, { size })).resolves.toBe(true);
    expect(requestDevice).toHaveBeenCalledTimes(1);
    expect(receiptPrint.openBluetoothPrintApp).not.toHaveBeenCalled();
  });

  it("says why it cannot print, never handing the stickers to Thermer", async () => {
    vi.stubGlobal("isSecureContext", false);
    await expect(print.printStickers(stickers, { size })).rejects.toThrow("Cetak stiker butuh alamat https.");
    vi.stubGlobal("isSecureContext", true);
    delete navigator.bluetooth;
    await expect(print.printStickers(stickers, { size })).rejects.toThrow("Cetak stiker butuh Google Chrome");
    Object.defineProperty(navigator, "bluetooth", { configurable: true, value: { requestDevice } });
    requestDevice.mockRejectedValueOnce(new Error("Bluetooth adapter not available."));
    await expect(print.printStickers(stickers, { size })).rejects.toThrow("Bluetooth HP mati.");
    expect(receiptPrint.openBluetoothPrintApp).not.toHaveBeenCalled();
  });
});
