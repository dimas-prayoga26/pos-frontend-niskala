// Stickers straight to a Bluetooth label printer from Chrome on Android, no
// other app: the laptop's own labels (stickerTspl), one page per sticker, so no
// blank label follows them as it does after Thermer's one long page. Checked on
// the EP807, which calls itself RPP02. Chrome allows it on HTTPS only.
import { buildStickerTspl } from "./stickerTspl";

// The print service of these printers, and where it takes what to print.
const PRINT_SERVICE = "000018f0-0000-1000-8000-00805f9b34fb";
const PRINT_CHARACTERISTIC = "00002af1-0000-1000-8000-00805f9b34fb";
const PRINTER_FILTERS = [{ services: [PRINT_SERVICE] }, { namePrefix: "RPP" }, { namePrefix: "EP" }];
// Each piece waits for the printer's answer; it broke off at 160 bytes.
const CHUNK_BYTES = 100;
const CONNECT_TIMEOUT_MS = 15000;

export const BLUETOOTH_NOT_PICKED = "Printer Bluetooth belum dipilih.";
export const BLUETOOTH_NOT_CONNECTED =
  "Printer Bluetooth tidak tersambung. Pastikan printer menyala dan dekat, lalu coba lagi.";
export const BLUETOOTH_OFF = "Bluetooth HP mati. Nyalakan Bluetooth lalu coba lagi.";
export const BLUETOOTH_NEEDS_HTTPS =
  "Cetak stiker butuh alamat https. Buka POS lewat https://pos.coffeeniskala.com lalu coba lagi.";
export const BLUETOOTH_NEEDS_CHROME =
  "Cetak stiker butuh Google Chrome di Android. Buka POS di Chrome lalu coba lagi.";

export const supportsBluetoothPrint = () =>
  Boolean(window.isSecureContext && navigator.bluetooth?.requestDevice);

// Why this page cannot print over Bluetooth, "" when it can.
export const bluetoothUnavailableReason = () => {
  if (!window.isSecureContext) return BLUETOOTH_NEEDS_HTTPS;
  if (!navigator.bluetooth?.requestDevice) return BLUETOOTH_NEEDS_CHROME;
  return "";
};

// The printer picked in Chrome's list, kept until the page is loaded again.
let printer = null;

const pickPrinter = async () => {
  if (printer) return printer;
  try {
    printer = await navigator.bluetooth.requestDevice({
      filters: PRINTER_FILTERS,
      optionalServices: [PRINT_SERVICE],
    });
  } catch (error) {
    // Chrome answers so when the phone's Bluetooth is off.
    if (/adapter|bluetooth is (off|disabled)|globally disabled/i.test(error?.message || "")) {
      throw new Error(BLUETOOTH_OFF);
    }
    throw new Error(BLUETOOTH_NOT_PICKED);
  }
  return printer;
};

const withTimeout = (promise, timeoutMs) => {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = window.setTimeout(() => reject(new Error("timeout")), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer));
};

const openPrinter = async (device) => {
  const server = await device.gatt.connect();
  const service = await server.getPrimaryService(PRINT_SERVICE);
  return service.getCharacteristic(PRINT_CHARACTERISTIC);
};

// true once the printer took every sticker; throws with what went wrong.
export const printStickersBluetooth = async (stickers, { size }) => {
  // Chrome shows its list only right after the tap: before anything is drawn.
  const device = await pickPrinter();
  const body = await buildStickerTspl(stickers, size);
  try {
    const characteristic = await withTimeout(openPrinter(device), CONNECT_TIMEOUT_MS);
    for (let at = 0; at < body.length; at += CHUNK_BYTES) {
      await characteristic.writeValueWithResponse(body.slice(at, at + CHUNK_BYTES));
    }
  } catch {
    // Picked again next time: it may have been another printer.
    printer = null;
    throw new Error(BLUETOOTH_NOT_CONNECTED);
  } finally {
    // It takes one device at a time: free for the next phone or for Thermer.
    device.gatt.disconnect();
  }
  return true;
};
