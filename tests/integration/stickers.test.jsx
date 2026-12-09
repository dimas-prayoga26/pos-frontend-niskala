import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import * as printer from "../../src/features/stickers/utils/printStickers";
import * as receiptPrint from "../../src/utils/printReceipt";
import { StickerCategorySettings, StickerStationPage } from "../../src/features/stickers";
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
vi.mock("../../src/features/stickers/utils/printStickers", () => ({
  printStickers: vi.fn(),
  printHtmlInFrame: vi.fn(),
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
  });

  it("prints by itself only the orders made after Cetak otomatis is turned on", async () => {
    const earlier = makeOrder(70, "Sudah Ada", at(-1000), [line(11, "Es Kopi Susu", 1)]);
    const foodOnly = makeOrder(71, "Makan", at(-1000), [line(21, "Rice Bowl Ayam", 1)]);
    let orders = [earlier, foodOnly];
    api.getOrders.mockImplementation(async () => ({ data: { data: orders } }));
    const { queryClient } = renderWithProviders(<StickerStationPage />, { route: "/stiker" });

    // An order without drinks has no stickers, so it is not listed.
    expect(await screen.findByRole("article", { name: "Stiker 2612-0070" })).toBeInTheDocument();
    expect(screen.queryByText("Makan")).not.toBeInTheDocument();
    expect(screen.getByText("1 belum dicetak")).toBeInTheDocument();

    const autoSwitch = screen.getByRole("switch", { name: /Cetak otomatis/ });
    fireEvent.click(autoSwitch);
    expect(autoSwitch).toHaveAttribute("aria-checked", "true");
    expect(window.localStorage.getItem("pos.stickerStation.autoSince")).toBeTruthy();
    // The order already there stays for the barista to print.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(printer.printStickers).not.toHaveBeenCalled();

    // A new order comes in (realtime refetches "orders").
    const incoming = makeOrder(72, "Budi", at(5000), [line(11, "Es Kopi Susu", 2, { note: "less sugar" })]);
    orders = [incoming, earlier, foodOnly];
    await act(() => queryClient.invalidateQueries({ queryKey: ["orders"] }));

    await waitFor(() => expect(printer.printStickers).toHaveBeenCalledTimes(1));
    const [stickers, options] = printer.printStickers.mock.calls[0];
    expect(stickers.map((sticker) => `${sticker.customerName} ${sticker.serviceLabel} ${sticker.number}/${sticker.total} ${sticker.note}`)).toEqual([
      "Budi Take Away 1/2 less sugar",
      "Budi Take Away 2/2 less sugar",
    ]);
    expect(options.size.id).toBe("38x19");
    await waitFor(() => expect(api.markOrderStickersPrinted).toHaveBeenCalledWith(72));

    // Printed once only, even when the list comes back before it is marked.
    orders = [{ ...incoming }, earlier, foodOnly];
    await act(() => queryClient.invalidateQueries({ queryKey: ["orders"] }));
    expect(printer.printStickers).toHaveBeenCalledTimes(1);

    // The barista prints the earlier one by hand.
    fireEvent.click(screen.getByRole("button", { name: "Cetak stiker 2612-0070" }));
    await waitFor(() => expect(api.markOrderStickersPrinted).toHaveBeenCalledWith(70));
    expect(printer.printStickers).toHaveBeenCalledTimes(2);
  });

  it("prints on Android only on a tap (Thermer on receipt paper), never by itself", async () => {
    receiptPrint.isAndroidDevice.mockReturnValue(true);
    window.localStorage.setItem("pos.stickerStation.autoSince", at(-60000));
    window.localStorage.setItem("pos.stickerStation.size", "struk58");
    api.getOrders.mockResolvedValue({
      data: { data: [makeOrder(76, "Android", at(-1000), [line(11, "Es Kopi Susu", 1)])] },
    });
    renderWithProviders(<StickerStationPage />, { route: "/stiker" });

    const card = await screen.findByRole("article", { name: "Stiker 2612-0076" });
    const autoSwitch = screen.getByRole("switch", { name: /Cetak otomatis/ });
    expect(autoSwitch).toBeDisabled();
    expect(autoSwitch).toHaveAttribute("aria-checked", "false");
    expect(screen.getByLabelText("Ukuran stiker")).toHaveValue("struk58");
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(printer.printStickers).not.toHaveBeenCalled();

    fireEvent.click(within(card).getByRole("button", { name: "Cetak stiker 2612-0076" }));
    await waitFor(() => expect(printer.printStickers).toHaveBeenCalledTimes(1));
    expect(printer.printStickers.mock.calls[0][1]).toMatchObject({ orderId: 76, size: { id: "struk58", roll: 58 } });
  });

  it("does not mark an order printed when the browser did not print it", async () => {
    printer.printStickers.mockResolvedValue(false);
    api.getOrders.mockResolvedValue({
      data: { data: [makeOrder(73, "Gagal", at(-1000), [line(11, "Es Kopi Susu", 1)])] },
    });
    renderWithProviders(<StickerStationPage />, { route: "/stiker" });

    fireEvent.click(await screen.findByRole("button", { name: "Cetak stiker 2612-0073" }));

    expect(await screen.findByText("Gagal", { selector: "span" })).toBeInTheDocument();
    expect(api.markOrderStickersPrinted).not.toHaveBeenCalled();
  });

  it("shows a printed order as printed and keeps the label size on this device", async () => {
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          makeOrder(74, "Lama", at(-1000), [line(11, "Es Kopi Susu", 1)], { stickersPrintedAt: "2026-12-08 15:20:00" }),
        ],
      },
    });
    renderWithProviders(<StickerStationPage />, { route: "/stiker" });

    const card = await screen.findByRole("article", { name: "Stiker 2612-0074" });
    expect(within(card).getByText("Tercetak 15:20")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: "Cetak stiker 2612-0074" })).toHaveTextContent("Cetak Ulang");

    fireEvent.change(screen.getByLabelText("Ukuran stiker"), { target: { value: "19x38" } });
    expect(window.localStorage.getItem("pos.stickerStation.size")).toBe("19x38");
    fireEvent.click(within(card).getByRole("button", { name: "Cetak stiker 2612-0074" }));
    await waitFor(() => expect(printer.printStickers).toHaveBeenCalledTimes(1));
    expect(printer.printStickers.mock.calls[0][1].size.id).toBe("19x38");
  });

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
