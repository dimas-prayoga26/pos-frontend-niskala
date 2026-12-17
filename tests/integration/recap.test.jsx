import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import RecapManagement from "../../src/components/dashboard/RecapManagement";
import { getJakartaDateKey } from "../../src/shared/lib/dates";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  addRecap: vi.fn(),
  getMenuItems: vi.fn(),
  getOrders: vi.fn(),
  getOrderItemCosts: vi.fn(),
  getRecaps: vi.fn(),
  getSemiItems: vi.fn(),
  getStockWastes: vi.fn(),
  getUsers: vi.fn(),
}));

const empty = { data: { data: [] } };
// A nota of today: 2 Latte (with a recipe) and 1 Air Mineral (none).
const order = {
  _id: 31,
  orderId: "ORD-31",
  orderDate: new Date().toISOString(),
  orderType: "Offline",
  orderStatus: "Completed",
  paymentMethod: "QRIS",
  bills: { total: 41000, tax: 0, totalWithTax: 41000 },
  items: [
    { id: "1-7", _id: 501, name: "Latte", quantity: 2, pricePerQuantity: 18000, price: 36000, hppCost: 6250 },
    { id: "1-9", _id: 502, name: "Air Mineral", quantity: 1, pricePerQuantity: 5000, price: 5000, hppCost: 0 },
  ],
};
const latteCosts = {
  id: 501,
  orderId: 31,
  name: "Latte",
  quantity: 2,
  hppCost: 6250,
  totalCost: 12500,
  hppStatus: "pending",
  lines: [
    { id: 1, name: "Susu", hppType: "standar", isPending: false, quantity: 150, unit: "ml", unitCost: 25, cost: 3750, totalQuantity: 300, totalCost: 7500 },
    { id: 2, name: "Espresso", hppType: "standar", isPending: false, quantity: 18, unit: "gr", unitCost: 125, cost: 2250, totalQuantity: 36, totalCost: 4500 },
    { id: 3, name: "Gula Aren Cair", hppType: "olahan", isPending: true, quantity: 1, unit: "porsi", unitCost: 250, cost: 250, totalQuantity: 2, totalCost: 500 },
  ],
};

const openNewRecap = async () => {
  renderWithProviders(<RecapManagement />, { preloadedState: { user: { role: "Admin", name: "Admin Uji" } } });
  fireEvent.click(screen.getByRole("button", { name: "New" }));
  return screen.findByRole("button", { name: "Latte" });
};

describe("Rekap New: rincian HPP of a menu sold", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getOrders.mockResolvedValue({ data: { data: [order] } });
    [api.getRecaps, api.getSemiItems, api.getUsers, api.getMenuItems].forEach((fn) => fn.mockResolvedValue(empty));
    api.getStockWastes.mockResolvedValue({ data: { data: { wastes: [], dailyTotals: [] } } });
  });

  it("opens the bahan of a sold menu with their COGS and the total cost", async () => {
    api.getOrderItemCosts.mockResolvedValue({ data: { success: true, data: latteCosts } });
    fireEvent.click(await openNewRecap());

    const dialog = await screen.findByRole("dialog", { name: "Latte" });
    expect(api.getOrderItemCosts).toHaveBeenCalledWith(501);
    expect(await within(dialog).findByText("2 terjual · HPP per porsi Rp 6.250")).toBeInTheDocument();
    const rows = within(dialog).getAllByRole("row");
    expect(rows.map((row) => Array.from(row.cells, (cell) => cell.textContent))).toEqual([
      ["Bahan", "Per Porsi", "COGS", "Total Pakai", "Total Cost"],
      ["Susu", "150 ml", "Rp 25 / ml", "300 ml", "Rp 7.500"],
      ["Espresso", "18 gr", "Rp 125 / gr", "36 gr", "Rp 4.500"],
      ["Gula Aren CairOlahan · sementara", "1 porsi", "Rp 250 / porsi", "2 porsi", "Rp 500"],
      ["Total Cost", "Rp 12.500"],
    ]);

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Latte" })).not.toBeInTheDocument());
  });

  it("says when a menu has no bahan, and when loading fails", async () => {
    api.getOrderItemCosts.mockResolvedValueOnce({
      data: { success: true, data: { id: 502, name: "Air Mineral", quantity: 1, hppCost: 0, totalCost: 0, lines: [] } },
    });
    await openNewRecap();
    fireEvent.click(screen.getByRole("button", { name: "Air Mineral" }));
    const dialog = await screen.findByRole("dialog", { name: "Air Mineral" });
    expect(await within(dialog).findByText("Tidak ada bahan tercatat saat menu ini terjual.")).toBeInTheDocument();
    expect(within(dialog).getByTestId("item-total-cost")).toHaveTextContent("Rp 0");
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));

    api.getOrderItemCosts.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Latte" }));
    expect(await screen.findByText("Gagal memuat rincian HPP.")).toBeInTheDocument();
  });
});

const asAdmin = { user: { _id: 1, name: "Admin", email: "a", phone: "1", role: "Admin", isAuth: true } };
const today = getJakartaDateKey();

describe("rekap new promos", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getSemiItems.mockResolvedValue({ data: { data: [] } });
    api.getStockWastes.mockResolvedValue({ data: { data: { wastes: [], dailyTotals: [] } } });
    api.getRecaps.mockResolvedValue({ data: { data: [] } });
    api.getUsers.mockResolvedValue({ data: { data: [] } });
    api.getMenuItems.mockResolvedValue({
      data: {
        data: [
          { id: 7, name: "Kopi Susu", isBundle: false },
          { id: 50, name: "Paket Hemat", isBundle: true },
        ],
      },
    });
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          {
            id: 1,
            orderDate: `${today} 10:00:00`,
            orderType: "Offline",
            paymentMethod: "Tunai",
            bills: { total: 43000, tax: 0, totalWithTax: 43000 },
            items: [
              // A free coffee for a review: 100% of 15.000.
              { id: "a", menuItemId: 40, name: "Menu review B5", quantity: 1, pricePerQuantity: 0, price: 0, discountPercent: 100, discountAmount: 15000 },
              // A promo at its own price, and an ordinary menu.
              { id: "b", menuItemId: 50, name: "Paket Hemat", quantity: 1, pricePerQuantity: 25000, price: 25000, discountPercent: 0, discountAmount: 0 },
              { id: "c", menuItemId: 7, name: "Kopi Susu", quantity: 1, pricePerQuantity: 18000, price: 18000, discountPercent: 0, discountAmount: 0 },
            ],
          },
        ],
      },
    });
  });

  it("adds a Total Promo card and shows promo lines marked, the discount in brackets", async () => {
    renderWithProviders(<RecapManagement />, { preloadedState: asAdmin });
    fireEvent.click(await screen.findByRole("button", { name: "New" }));

    const card = (await screen.findByText("Total Promo")).parentElement;
    expect(card).toHaveTextContent(/^Total Promo\(-Rp\s15\.000\)$/);

    const rowOf = async (name) => (await screen.findByText(name)).closest("tr");
    const review = await rowOf("Menu review B5");
    expect(within(review).getByText("Promo")).toBeInTheDocument();
    expect(within(review).getByText(/^Rp\s15\.000$/)).toBeInTheDocument();
    expect(within(review).getByText(/^\(-Rp\s15\.000\)$/)).toBeInTheDocument();

    expect(within(await rowOf("Paket Hemat")).getByText("Promo")).toBeInTheDocument();
    expect(within(await rowOf("Kopi Susu")).queryByText("Promo")).not.toBeInTheDocument();
  });

  it("keeps a Konsumsi Crew out of Total Promo, on a card and lines of its own", async () => {
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          {
            id: 2,
            orderDate: `${today} 12:30:00`,
            orderType: "Crew",
            paymentMethod: "Crew",
            customerDetails: { name: "Budi" },
            bills: { total: 0, tax: 0, totalWithTax: 0 },
            items: [
              { id: "d", menuItemId: 7, name: "Nasi Goreng Crew", quantity: 1, pricePerQuantity: 0, price: 0, discountPercent: 100, discountAmount: 20000 },
            ],
          },
        ],
      },
    });
    renderWithProviders(<RecapManagement />, { preloadedState: asAdmin });
    fireEvent.click(await screen.findByRole("button", { name: "New" }));

    expect((await screen.findByText("Total Promo")).parentElement).toHaveTextContent(/^Total PromoRp\s0$/);
    expect(screen.getByText("Konsumsi Crew").parentElement).toHaveTextContent(/^Konsumsi Crew\(-Rp\s20\.000\)$/);
    const row = (await screen.findByText("Nasi Goreng Crew")).closest("tr");
    // A Crew badge, and Crew as its payment.
    expect(within(row).getAllByText("Crew")).toHaveLength(2);
    expect(within(row).queryByText("Promo")).not.toBeInTheDocument();
  });
});

describe("Rekap Old", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getOrders.mockResolvedValue({ data: { data: [order] } });
    [api.getRecaps, api.getSemiItems, api.getUsers, api.getMenuItems].forEach((fn) => fn.mockResolvedValue(empty));
    api.getStockWastes.mockResolvedValue({ data: { data: { wastes: [], dailyTotals: [] } } });
  });

  it("is daily only, and its form takes Cash, QRIS and Saldo online masuk but no Transfer masuk", async () => {
    renderWithProviders(<RecapManagement />, { preloadedState: { user: { role: "Admin", name: "Admin Uji" } } });

    expect(await screen.findByText("Rekap transaksi harian.")).toBeInTheDocument();
    ["Harian", "Mingguan", "Bulanan"].forEach((name) =>
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument()
    );

    fireEvent.click(await screen.findByRole("button", { name: "Tambah Rekap" }));
    expect(await screen.findByText("Input Rekap Harian")).toBeInTheDocument();
    expect(screen.getByText("Cash masuk (Rp)")).toBeInTheDocument();
    expect(screen.getByText("QRIS masuk (Rp)")).toBeInTheDocument();
    expect(screen.queryByText("Transfer masuk (Rp)")).not.toBeInTheDocument();
    // What GoFood, Grab, ... paid out, typed like the other amounts.
    const online = screen.getByText("Saldo online masuk (Rp)").closest("label").querySelector("input");
    fireEvent.change(online, { target: { value: "76000" } });
    expect(online).toHaveValue("76.000");
    // The menu pickers still follow the money inputs.
    expect(screen.getByText("Menu paling laku")).toBeInTheDocument();
    expect(screen.getByText("Menu kurang laku")).toBeInTheDocument();
  });

  it("fills every amount from the day's notas (QRIS less MDR, online less platform), editable, with a Riwayat", async () => {
    const nota = (id, time, fields) => ({
      id,
      orderId: `ORD-${id}`,
      orderDate: `${today} ${time}`,
      orderStatus: "Completed",
      items: [],
      ...fields,
    });
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          nota(1, "09:00:00", { orderType: "Offline", paymentMethod: "Tunai", bills: { total: 50000, tax: 0, totalWithTax: 50000 } }),
          // Above Rp100.000: MDR 0,7%; up to it: no fee.
          nota(2, "10:00:00", { orderType: "Offline", paymentMethod: "QRIS", bills: { total: 150000, tax: 0, totalWithTax: 150000 } }),
          nota(3, "11:00:00", { orderType: "Offline", paymentMethod: "QRIS", bills: { total: 41000, tax: 0, totalWithTax: 41000 } }),
          // GoFood paid 80.000 of 100.000 after its 20.000.
          nota(4, "12:00:00", {
            orderType: "Online",
            orderPlatform: "GoFood",
            paymentMethod: "GoFood",
            platformTax: 20000,
            bills: { total: 100000, tax: 0, totalWithTax: 80000 },
          }),
          // A crew meal is no transaksi.
          nota(5, "13:00:00", { orderType: "Crew", paymentMethod: "Crew", bills: { total: 0, tax: 0, totalWithTax: 0 } }),
        ],
      },
    });
    renderWithProviders(<RecapManagement />, { preloadedState: asAdmin });
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Rekap" }));
    await screen.findByText("Input Rekap Harian");

    const inputOf = (label) => screen.getByText(label).closest("label").querySelector("input");
    const hintOf = (label) => screen.getByText(label).closest("label").parentElement;
    await waitFor(() => expect(inputOf("Total transaksi")).toHaveValue(4));
    expect(inputOf("Omzet offline (Rp)")).toHaveValue("241.000");
    expect(inputOf("Omzet online (Rp)")).toHaveValue("100.000");
    expect(inputOf("Cash masuk (Rp)")).toHaveValue("50.000");
    expect(inputOf("QRIS masuk (Rp)")).toHaveValue("189.950");
    expect(hintOf("QRIS masuk (Rp)")).toHaveTextContent(/Sistem: Rp\s189\.950Rp\s191\.000 - MDR Rp\s1\.050/);
    expect(inputOf("Saldo online masuk (Rp)")).toHaveValue("80.000");
    expect(hintOf("Saldo online masuk (Rp)")).toHaveTextContent(/Rp\s100\.000 - Platform Rp\s20\.000/);
    expect(hintOf("Total transaksi")).toHaveTextContent("Sistem: 4 nota");

    // Still editable: the gap shows, and ↺ puts the system amount back.
    fireEvent.change(inputOf("Cash masuk (Rp)"), { target: { value: "45000" } });
    expect(hintOf("Cash masuk (Rp)")).toHaveTextContent(/Selisih -Rp\s5\.000/);
    fireEvent.click(screen.getByRole("button", { name: "Pakai angka sistem untuk Cash masuk (Rp)" }));
    expect(inputOf("Cash masuk (Rp)")).toHaveValue("50.000");
    expect(hintOf("Cash masuk (Rp)")).not.toHaveTextContent("Selisih");

    fireEvent.click(screen.getByRole("button", { name: "Riwayat" }));
    const history = await screen.findByRole("dialog", { name: "Riwayat Pesanan" });
    const rows = within(history).getAllByRole("row");
    // Header, 5 notas (the crew meal too) and the total.
    expect(rows).toHaveLength(7);
    expect(rows[2]).toHaveTextContent(/ORD-2.*Offline.*QRIS.*Rp\s150\.000.*-Rp\s1\.050.*Rp\s148\.950/);
    expect(rows[4]).toHaveTextContent(/ORD-4.*GoFood.*Rp\s100\.000.*-Rp\s20\.000.*Rp\s80\.000/);
    expect(rows[5]).toHaveTextContent(/ORD-5.*Crew/);
    expect(within(history).getByText("QRIS masuk").nextSibling).toHaveTextContent(/Rp\s189\.950/);
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Riwayat Pesanan" })).not.toBeInTheDocument());
    expect(screen.getByText("Input Rekap Harian")).toBeInTheDocument();

    // The petugas is the account logged in, not picked.
    const officer = inputOf("Shift / petugas");
    expect(officer).toHaveValue("Admin");
    expect(officer).toHaveAttribute("readonly");
    expect(screen.queryByText("Pilih petugas")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Simpan Rekap Harian?")).toBeInTheDocument();
  });

  it("shows each saved day's Uang cash in Rekap Old", async () => {
    api.getOrders.mockResolvedValue({ data: { data: [] } });
    api.getRecaps.mockResolvedValue({
      data: {
        data: [
          { id: 7, recapDate: today, shiftOfficer: "Admin", totalRevenue: 320000, cashIn: 125000, qrisIn: 195000, dailyExpense: 0 },
        ],
      },
    });
    renderWithProviders(<RecapManagement />, { preloadedState: asAdmin });

    const header = await screen.findByRole("columnheader", { name: "Uang cash" });
    const row = (await screen.findByText(/Rp\s125\.000/)).closest("tr");
    expect(row.cells[header.cellIndex]).toHaveTextContent(/^Rp\s125\.000$/);
    expect(row.cells).toHaveLength(header.closest("tr").cells.length);
  });
});
