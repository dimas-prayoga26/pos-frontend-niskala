import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import * as printer from "../../src/features/stickers/utils/printStickers";
import * as direct from "../../src/features/stickers/utils/directPrint";
import * as receiptPrint from "../../src/utils/printReceipt";
import { StickerCategorySettings } from "../../src/features/stickers";
import { BLUETOOTH_NEEDS_HTTPS } from "../../src/features/stickers/utils/bluetoothPrint";
import Header from "../../src/app/layouts/Header";
import { OrdersPage } from "../../src/features/orders";
import MenuPage from "../../src/features/pos/pages/MenuPage";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  addOrder: vi.fn(),
  getCategories: vi.fn(),
  getMenuItems: vi.fn(),
  getOrderPlatforms: vi.fn(),
  getOrders: vi.fn(),
  markOrderStickersPrinted: vi.fn(),
  updateStickerCategories: vi.fn(),
}));
vi.mock("../../src/utils/printReceipt", async (importOriginal) => ({
  ...(await importOriginal()),
  isAndroidDevice: vi.fn(() => false),
}));
vi.mock("../../src/features/stickers/utils/printStickers", async (importOriginal) => ({
  ...(await importOriginal()),
  printStickers: vi.fn(),
  printHtmlInFrame: vi.fn(),
}));
vi.mock("../../src/features/stickers/utils/directPrint", async (importOriginal) => ({
  ...(await importOriginal()),
  getLabelPrinters: vi.fn(async () => null),
}));

const drinks = { id: 1, name: "White Coffee", printSticker: true };
const food = { id: 2, name: "Rice Bowl", printSticker: false };
const menuItems = [
  { id: 11, categoryId: 1, name: "Es Kopi Susu", price: 18000, regularPrice: 18000, category: drinks },
  { id: 21, categoryId: 2, name: "Rice Bowl Ayam", price: 25000, regularPrice: 25000, category: food },
];
const line = (sourceMenuItemId, name, quantity, extra = {}) => ({
  id: `x-${sourceMenuItemId}`,
  sourceMenuItemId,
  name,
  quantity,
  price: 18000 * quantity,
  pricePerQuantity: 18000,
  ...extra,
});
const makeOrder = (id, name, createdAt, items, extra = {}) => ({
  id,
  _id: id,
  orderId: `2612-00${id}`,
  customerDetails: { name },
  orderType: "Offline",
  serviceType: "Take Away",
  orderStatus: "In Progress",
  orderDate: createdAt,
  createdAt,
  bills: { total: 36000, tax: 0, totalWithTax: 36000 },
  items,
  paymentMethod: "Tunai",
  stickersPrintedAt: null,
  ...extra,
});
const at = (offsetMs) => new Date(Date.now() + offsetMs).toISOString();

describe("Stiker pesanan", () => {
  beforeEach(() => {
    window.localStorage.clear();
    Element.prototype.scrollTo ??= () => {};
    api.getMenuItems.mockResolvedValue({ data: { data: menuItems } });
    api.getCategories.mockResolvedValue({ data: { data: [drinks, food] } });
    api.getOrderPlatforms.mockResolvedValue({ data: { data: [] } });
    api.markOrderStickersPrinted.mockReset();
    api.markOrderStickersPrinted.mockResolvedValue({ data: { data: {} } });
    printer.printStickers.mockReset();
    printer.printStickers.mockResolvedValue(true);
    receiptPrint.isAndroidDevice.mockReturnValue(false);
    direct.getLabelPrinters.mockReset();
    direct.getLabelPrinters.mockResolvedValue(null);
  });

  const openStickers = async (count) => {
    fireEvent.click(await screen.findByRole("button", { name: "Order actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Lihat Detail" }));
    fireEvent.click(await within(await screen.findByRole("dialog")).findByRole("button", { name: `Stiker (${count})` }));
  };

  it("prints an order's stickers from Order Details, beside the receipt's Print", async () => {
    api.getOrders.mockResolvedValue({
      data: { data: [makeOrder(75, "Detail", at(-1000), [line(11, "Es Kopi Susu", 2), line(21, "Rice Bowl Ayam", 1)])] },
    });
    renderWithProviders(<OrdersPage />, { route: "/orders" });

    fireEvent.click(await screen.findByRole("button", { name: "Order actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Lihat Detail" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Print" })).toBeInTheDocument();
    const stickerButton = await within(dialog).findByRole("button", { name: "Stiker (2)" });

    fireEvent.click(stickerButton);
    await waitFor(() => expect(api.markOrderStickersPrinted).toHaveBeenCalledWith(75));
    expect(printer.printStickers.mock.calls[0][0]).toHaveLength(2);
    // No settings page: the EP807's 40 × 30 label (the foot at its bottom), at its Geser.
    expect(printer.printStickers.mock.calls[0][1]).toEqual({
      size: expect.objectContaining({ id: "label-40x30", width: 40, height: 30, offsetX: -4.5 }),
    });
  });

  it("keeps the label size and Geser cetak this device saved before", async () => {
    window.localStorage.setItem("pos.stickerStation.size", "label-40x30");
    window.localStorage.setItem("pos.stickerStation.offsetX", "4");
    api.getOrders.mockResolvedValue({
      data: { data: [makeOrder(77, "Geser", at(-1000), [line(11, "Es Kopi Susu", 1)])] },
    });
    renderWithProviders(<OrdersPage />, { route: "/orders" });

    await openStickers(1);
    await waitFor(() => expect(printer.printStickers).toHaveBeenCalledTimes(1));
    expect(printer.printStickers.mock.calls[0][1].size).toMatchObject({ width: 40, height: 30, offsetX: 4 });
  });

  it("prints a phone's stickers as labels over Bluetooth at the EP807's Geser, never asking a receipt paper", async () => {
    receiptPrint.isAndroidDevice.mockReturnValue(true);
    // Picked before, for Thermer: not used any more.
    window.localStorage.setItem("pos.stickerStation.size", "struk58");
    window.localStorage.setItem("pos.stickerStation.printer", "thermer-receipt");
    api.getOrders.mockResolvedValue({
      data: { data: [makeOrder(78, "HP", at(-1000), [line(11, "Es Kopi Susu", 2)])] },
    });
    renderWithProviders(<OrdersPage />, { route: "/orders" });

    await openStickers(2);
    await waitFor(() => expect(api.markOrderStickersPrinted).toHaveBeenCalledWith(78));
    expect(screen.queryByRole("button", { name: "58 mm" })).not.toBeInTheDocument();
    expect(printer.printStickers.mock.calls[0][1]).toEqual({
      size: expect.objectContaining({ id: "label-40x30", width: 40, height: 30, offsetX: -4.5 }),
    });
  });

  it("says why a phone could not print, and leaves the stickers unprinted", async () => {
    receiptPrint.isAndroidDevice.mockReturnValue(true);
    printer.printStickers.mockRejectedValue(new Error(BLUETOOTH_NEEDS_HTTPS));
    api.getOrders.mockResolvedValue({
      data: { data: [makeOrder(79, "Http", at(-1000), [line(11, "Es Kopi Susu", 1)])] },
    });
    renderWithProviders(<OrdersPage />, { route: "/orders" });

    await openStickers(1);
    expect(await screen.findByText(BLUETOOTH_NEEDS_HTTPS)).toBeInTheDocument();
    expect(api.markOrderStickersPrinted).not.toHaveBeenCalled();
  });

  it("has no Stiker pesanan page in the header", () => {
    renderWithProviders(<Header />, {
      route: "/menu",
      preloadedState: { user: { isAuth: true, name: "Admin", role: "Admin" } },
    });

    expect(screen.getByTitle("Buka dashboard")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stiker pesanan" })).not.toBeInTheDocument();
  });

  it("asks Dine In or Take Away on an Offline order and sends it", async () => {
    api.addOrder.mockReset();
    api.addOrder.mockReturnValue(new Promise(() => {}));
    renderWithProviders(<MenuPage />, { route: "/menu" });
    await screen.findAllByText("Es Kopi Susu");

    const group = screen.getByRole("group", { name: "Dine In / Take Away" });
    expect(within(group).getByRole("button", { name: "Dine In" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(group).getByRole("button", { name: "Take Away" }));
    expect(screen.getByText(/#New \/ Offline \/ Take Away/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "+" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Tunai" }));
    fireEvent.click(screen.getByRole("button", { name: "Place Order" }));

    await waitFor(() => expect(api.addOrder).toHaveBeenCalledTimes(1));
    expect(api.addOrder.mock.calls[0][0]).toMatchObject({ orderType: "Offline", serviceType: "Take Away" });

    // Online orders are not asked.
    fireEvent.click(screen.getByRole("button", { name: "Online" }));
    expect(screen.queryByRole("group", { name: "Dine In / Take Away" })).not.toBeInTheDocument();
  });

  it("lets an admin choose the categories that get a sticker", async () => {
    api.updateStickerCategories.mockResolvedValue({ data: { data: [] } });
    renderWithProviders(<StickerCategorySettings />, { route: "/dashboard" });

    const coffee = await screen.findByRole("checkbox", { name: "Cetak stiker White Coffee" });
    const riceBowl = screen.getByRole("checkbox", { name: "Cetak stiker Rice Bowl" });
    expect(coffee).toBeChecked();
    expect(riceBowl).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Simpan" })).toBeDisabled();

    fireEvent.click(riceBowl);
    fireEvent.click(coffee);
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));

    await waitFor(() => expect(api.updateStickerCategories).toHaveBeenCalled());
    expect(api.updateStickerCategories.mock.calls[0][0]).toEqual([2]);
  });
});
