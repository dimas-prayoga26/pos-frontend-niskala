import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import Metrics from "../../src/components/dashboard/Metrics";
import { getJakartaDateKey } from "../../src/shared/lib/dates";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  getCategories: vi.fn(),
  getMenuItems: vi.fn(),
  getOrders: vi.fn(),
  getPaymentSourceSpending: vi.fn(),
  getPaymentSources: vi.fn(),
  getRecaps: vi.fn(),
  getStockItems: vi.fn(),
  getStockWastes: vi.fn(),
}));

// jsdom has no PointerEvent: as a MouseEvent a swipe carries its clientX.
if (!window.PointerEvent) window.PointerEvent = class PointerEvent extends MouseEvent {};

const today = getJakartaDateKey();
const makeOrder = (id, totalWithTax, extra = {}) => ({
  id,
  orderDate: `${today} 10:00:00`,
  orderType: "Offline",
  paymentMethod: "Tunai",
  bills: { total: totalWithTax, tax: 0, totalWithTax },
  items: [],
  ...extra,
});

const orders = [
  makeOrder(1, 100000, { paymentMethod: "QRIS" }),
  // A bahan olahan waits for the day to close (Modul 2).
  // 2 Nasi Telur: HPP 3.800 a portion, 1.800 of it the Nasi (olahan).
  makeOrder(2, 50000, {
    hppStatus: "pending",
    items: [{ id: "1-5", name: "Nasi Telur", quantity: 2, pricePerQuantity: 25000, price: 50000, hppCost: 3800, hppOlahan: 1800 }],
  }),
  makeOrder(3, 90000, {
    orderType: "Online",
    orderPlatform: "ShopeeFood",
    platformTax: 10000,
    paymentMethod: "QRIS",
  }),
  makeOrder(4, 200000, {
    paymentMethod: "QRIS",
    cateringDetails: { paymentPlan: "Full" },
  }),
];

const cardOf = (title) =>
  screen.getByText(title).closest('[class*="min-h-[124px]"]');

describe("dashboard metrics", () => {
  beforeEach(() => {
    const empty = { data: { data: [] } };
    api.getCategories.mockResolvedValue(empty);
    api.getMenuItems.mockResolvedValue(empty);
    api.getRecaps.mockResolvedValue(empty);
    api.getStockItems.mockResolvedValue(empty);
    api.getOrders.mockResolvedValue({ data: { data: orders } });
    api.getStockWastes.mockResolvedValue({ data: { data: { wastes: [], dailyTotals: [] } } });
    api.getPaymentSources.mockResolvedValue({
      data: {
        data: [
          { id: 1, name: "Uang Tunai (Kasir)", balance: 500000 },
          { id: 2, name: "Rek. Penjualan (Mandiri)", balance: 2000000 },
          { id: 3, name: "Rek. Perusahaan Niskala", balance: 0 },
        ],
      },
    });
    api.getPaymentSourceSpending.mockResolvedValue({
      data: { data: [{ paymentSourceId: 2, total: 150000 }, { paymentSourceId: 3, total: 20000 }] },
    });
  });

  it("shows admins a Sumber Dana row of Total Dana, Dana Masuk and Dana Keluar since 1 Desember 2026, each with a +", async () => {
    // Before 1 Desember and Konsumsi Crew bring nothing.
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          ...orders,
          makeOrder(5, 70000, { orderDate: "2026-11-30 21:00:00" }),
          makeOrder(6, 0, { orderType: "Crew" }),
        ],
      },
    });
    const asAdmin = { user: { _id: 1, name: "Admin", email: "a", phone: "1", role: "Admin", isAuth: true } };
    const { unmount } = renderWithProviders(<Metrics />, { route: "/dashboard", preloadedState: asAdmin });

    const funds = await screen.findByRole("region", { name: "Sumber Dana" });
    expect(funds).toHaveTextContent("Dana masuk dan keluar sejak 1 Desember 2026.");
    expect(api.getPaymentSourceSpending).toHaveBeenCalledWith("2026-12-01");
    const cards = ["Total Dana", "Dana Masuk", "Dana Keluar"].map((title) => within(funds).getByText(title).closest('[class*="min-h-[124px]"]'));
    const valuesOf = (card) =>
      within(card).getAllByRole("group", { hidden: true }).map((slide) => slide.textContent.replace(/\s/g, " "));
    // Masuk: cash 50.000 to the kasir; QRIS 100.000 (no fee up to Rp100.000),
    // ShopeeFood 90.000 after its cut and catering 200.000 - 0,7% to Rek.
    // Penjualan, as Total Penjualan. Keluar: the belanja of each source.
    // Total: masuk - keluar.
    await waitFor(() =>
      expect(valuesOf(cards[1])).toEqual([
        "Semua sumber danaRp 438.600",
        "Uang Tunai (Kasir)Rp 50.000",
        "Rek. PenjualanRp 388.600",
        "Rek. Perusahaan NiskalaRp 0",
      ])
    );
    expect(valuesOf(cards[2])).toEqual([
      "Semua sumber danaRp 170.000",
      "Uang Tunai (Kasir)Rp 0",
      "Rek. PenjualanRp 150.000",
      "Rek. Perusahaan NiskalaRp 20.000",
    ]);
    expect(valuesOf(cards[0])).toEqual([
      "Semua sumber danaRp 268.600",
      "Uang Tunai (Kasir)Rp 50.000",
      "Rek. PenjualanRp 238.600",
      "Rek. Perusahaan Niskala-Rp 20.000",
    ]);
    expect(within(funds).getAllByRole("button", { name: /^Tambah / }).map((button) => button.getAttribute("aria-label"))).toEqual([
      "Tambah sumber dana",
      "Tambah dana masuk",
      "Tambah dana keluar",
    ]);

    // Total Dana slides through all sumber dana, then each one.
    const carousel = within(cards[0]).getByRole("region", { name: "Sumber dana" });
    const slides = () => within(carousel).getAllByRole("group", { hidden: true });
    await waitFor(() => expect(slides()).toHaveLength(4));
    expect(slides().map((slide) => slide.getAttribute("aria-label"))).toEqual([
      "1 dari 4: Semua sumber dana",
      "2 dari 4: Uang Tunai (Kasir)",
      "3 dari 4: Rek. Penjualan",
      "4 dari 4: Rek. Perusahaan Niskala",
    ]);
    const shown = () => slides().findIndex((slide) => slide.getAttribute("aria-hidden") === "false");
    const track = slides()[0].parentElement;
    expect(shown()).toBe(0);
    fireEvent.click(within(carousel).getByRole("button", { name: "Sumber berikutnya" }));
    expect(shown()).toBe(1);
    expect(track).toHaveStyle({ transform: "translateX(-100%)" });
    fireEvent.click(within(carousel).getByRole("button", { name: "Tampilkan Rek. Perusahaan Niskala" }));
    expect(shown()).toBe(3);
    // Past the last: back to the first; before the first: the last.
    fireEvent.click(within(carousel).getByRole("button", { name: "Sumber berikutnya" }));
    expect(shown()).toBe(0);
    fireEvent.click(within(carousel).getByRole("button", { name: "Sumber sebelumnya" }));
    expect(shown()).toBe(3);
    // A swipe to the right goes back, a short drag does nothing.
    fireEvent.pointerDown(track.parentElement, { clientX: 200 });
    fireEvent.pointerUp(track.parentElement, { clientX: 260 });
    expect(shown()).toBe(2);
    fireEvent.pointerDown(track.parentElement, { clientX: 200 });
    fireEvent.pointerUp(track.parentElement, { clientX: 190 });
    expect(shown()).toBe(2);
    fireEvent.pointerDown(track.parentElement, { clientX: 200 });
    fireEvent.pointerUp(track.parentElement, { clientX: 100 });
    expect(shown()).toBe(3);

    // Dana Masuk and Dana Keluar slide the same way, each on its own.
    for (const [card, name] of [[cards[1], "Dana masuk per sumber"], [cards[2], "Dana keluar per sumber"]]) {
      const region = within(card).getByRole("region", { name });
      const own = within(region).getAllByRole("group", { hidden: true });
      expect(own.map((slide) => slide.getAttribute("aria-label"))).toEqual([
        "1 dari 4: Semua sumber dana",
        "2 dari 4: Uang Tunai (Kasir)",
        "3 dari 4: Rek. Penjualan",
        "4 dari 4: Rek. Perusahaan Niskala",
      ]);
      fireEvent.click(within(region).getByRole("button", { name: "Sumber berikutnya" }));
      expect(own[1]).toHaveAttribute("aria-hidden", "false");
    }
    expect(shown()).toBe(3);
    unmount();

    // Kasir: no Sumber Dana.
    renderWithProviders(<Metrics />, {
      route: "/dashboard",
      preloadedState: { user: { ...asAdmin.user, role: "Cashier" } },
    });
    expect(await screen.findByText("Untung Kotor")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Sumber Dana" })).not.toBeInTheDocument();
    expect(screen.queryByText("Dana Masuk")).not.toBeInTheDocument();
    expect(api.getPaymentSources).toHaveBeenCalledTimes(1);
    expect(api.getPaymentSourceSpending).toHaveBeenCalledTimes(1);
  });

  it("leaves Biaya Wastage out of Keuntungan", async () => {
    renderWithProviders(<Metrics />, { route: "/dashboard" });

    expect(await screen.findByText("Untung Kotor")).toBeInTheDocument();
    expect(screen.queryByText("Biaya Wastage")).not.toBeInTheDocument();
    expect(api.getStockWastes).not.toHaveBeenCalled();
  });

  it("shows sales after QRIS 0.7% (above Rp100.000) and platform fee deductions", async () => {
    renderWithProviders(<Metrics />, { route: "/dashboard" });

    // Offline: 100.000 QRIS (fee-free up to Rp100.000) + 50.000 cash.
    await waitFor(() =>
      expect(cardOf("Penjualan Offline")).toHaveTextContent(/Rp\s150\.000$/)
    );
    // Online: 100.000 gross - 10.000 platform fee.
    expect(cardOf("Penjualan Online")).toHaveTextContent(/Rp\s90\.000$/);
    // Catering: 200.000 QRIS - 0,7%.
    expect(cardOf("Penjualan Catering")).toHaveTextContent(/Rp\s198\.600$/);
    expect(cardOf("Total Penjualan")).toHaveTextContent(/Rp\s438\.600$/);
    // Keuntungan follows Rekap New, so it counts days without a daily recap too.
    expect(
      screen.getByText("Penjualan Bersih").closest(".min-w-0")
    ).toHaveTextContent(/Rp\s438\.600$/);
    // HPP apart: the telur (standar) and the Nasi (olahan), which is
    // provisional until the day closes; Untung Kotor takes off both.
    const flowStep = (label) => screen.getByText(label).closest(".min-w-0");
    expect(flowStep("HPP Standar")).toHaveTextContent(/Rp\s4\.000$/);
    expect(flowStep("HPP Olahan")).toHaveTextContent(/Rp\s3\.600Sementara: 1 nota HPP Pending$/);
    expect(flowStep("Untung Kotor")).toHaveTextContent(/Rp\s431\.000$/);
    expect(screen.queryByText("HPP")).not.toBeInTheDocument();
  });
});
