import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import $ from "jquery";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import Dashboard from "../../src/features/dashboard/pages/DashboardPage";
import { periodRange } from "../../src/features/inventory/utils/periods";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  // Pengaturan → API: the loyalty key is set (a test may answer otherwise).
  getIntegrationStatus: vi.fn(async () => ({ data: { success: true, data: { loyalty: true } } })),
  getCategories: vi.fn(),
  getLoyaltyMembers: vi.fn(),
  getLoyaltyProgram: vi.fn(),
  getMenuItems: vi.fn(),
  getOrders: vi.fn(),
  getPaymentSourceGap: vi.fn(async () => ({ data: { data: { months: [], sources: [] } } })),
  getPaymentSources: vi.fn(),
  getPurchaseDrafts: vi.fn(),
  getPurchaseNotas: vi.fn(),
  getBelanjaNotas: vi.fn(),
  getPurchases: vi.fn(),
  getSemiItems: vi.fn(),
  getShoppingSummary: vi.fn(),
  getMerks: vi.fn(() => Promise.resolve({ data: { data: [] } })),
  getShoppingSuppliers: vi.fn(),
  getStockItems: vi.fn(),
  getSupplyItems: vi.fn(),
  getSupplyPurchaseDrafts: vi.fn(),
  getSupplyPurchaseNotas: vi.fn(),
}));
// The Metrik tab opens first; its charts are not what this test is about.
vi.mock("../../src/components/dashboard/Metrics", () => ({ default: () => <p>Metrik</p> }));

const user = (role) => ({ user: { _id: 1, name: role, email: "u", phone: "1", role, isAuth: true } });
const draft = (id, kind) => ({
  id,
  kind,
  date: "2026-10-30",
  suplierId: 1,
  supplierName: "Pasar Uji",
  paymentSourceId: 1,
  total: 10000,
  createdBy: "Kasir",
  createdAt: "2026-10-30 08:00:00",
  items: [{ id: id * 10, itemName: "Gula", quantity: 1, unit: "kg", unitPrice: 10000, total: 10000 }],
  attachments: [],
});
// The dashboard bar, badges left out; Pengaturan is its gear (aria-label).
const menuNames = () =>
  within(screen.getByRole("navigation", { name: "Menu dashboard" }))
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") || button.textContent.replace(/\d+$/, ""));

describe("dashboard menus: Stok Bahan holds what is on hand, Belanja the purchases", () => {
  beforeEach(() => {
    api.getOrders.mockResolvedValue({ data: { data: [] } });
    api.getStockItems.mockResolvedValue({ data: { data: [] } });
    api.getSemiItems.mockResolvedValue({ data: { data: [] } });
    api.getSupplyItems.mockResolvedValue({ data: { data: [] } });
    api.getPurchases.mockResolvedValue({ data: { data: { purchases: [], itemGroups: [], total: 0 } } });
    api.getPurchaseNotas.mockResolvedValue({ data: { data: { notas: [], total: 0, page: 1 } } });
    api.getBelanjaNotas.mockResolvedValue({ data: { data: { struks: [], total: 0, page: 1 } } });
    api.getSupplyPurchaseNotas.mockResolvedValue({ data: { data: { notas: [], total: 0, page: 1 } } });
    api.getShoppingSuppliers.mockResolvedValue({ data: { data: [] } });
    api.getShoppingSummary.mockResolvedValue({ data: { data: null } });
    api.getPaymentSources.mockResolvedValue({ data: { data: [] } });
    api.getPurchaseDrafts.mockResolvedValue({ data: { data: [draft(5, "raw")] } });
    api.getSupplyPurchaseDrafts.mockResolvedValue({ data: { data: [draft(6, "supply")] } });
  });

  it("puts Pengeluaran right after Stok Bahan with the number of draft nota", async () => {
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    // Member Stamp Card shows once loyalty answered (set up in Pengaturan → API).
    expect(await screen.findByRole("button", { name: "Member Stamp Card" })).toBeInTheDocument();
    expect(menuNames()).toEqual(["Metrik", "Stok Bahan", "Pengeluaran", "Gap Rekening", "Menu", "Member Stamp Card", "Rekap", "Pengaturan"]);
    expect(await screen.findByRole("button", { name: "Pengeluaran 2" })).toBeInTheDocument();
    // Nothing to restock: no badge, not a 0.
    expect(screen.getByRole("button", { name: "Stok Bahan" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Pengeluaran 2" }));
    expect(screen.getByRole("heading", { name: "Pengeluaran" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tambah Belanja" })).toBeInTheDocument();
    expect(await screen.findByText("Draft Nota Menunggu Posting (2)")).toBeInTheDocument();
    // The history opens Per Nota.
    // The history opens on Semua: every belanja as one struk.
    expect(await screen.findByText("Belum ada belanja tersimpan.")).toBeInTheDocument();
    expect(api.getBelanjaNotas).toHaveBeenCalledWith({ search: "", page: 1, ...periodRange("month") });
  });

  it("counts the bahan baku to restock on the Stok Bahan menu", async () => {
    api.getStockItems.mockResolvedValue({
      data: {
        data: ["HAMPIR HABIS", "HARUS ORDER", "AMAN", "AMAN", "BEBAS STOK"].map((status, index) => ({
          id: index + 1,
          name: `Bahan ${index + 1}`,
          unit: "pcs",
          stock: 1,
          minimumStock: 0,
          status,
        })),
      },
    });
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    expect(await screen.findByRole("button", { name: "Stok Bahan 2" })).toBeInTheDocument();
  });

  it("keeps only bahan baku and bahan olahan under Stok Bahan", async () => {
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    fireEvent.click(screen.getByRole("button", { name: /^Stok Bahan/ }));

    const page = screen.getByRole("heading", { name: "Stok Management" }).closest("div.container");
    for (const tab of ["Bahan Baku", "Bahan Olahan"]) {
      expect(within(page).getByRole("button", { name: tab })).toBeInTheDocument();
    }
    // Barang Lainnya are seen in the Belanja menu.
    expect(within(page).queryByRole("button", { name: "Lainnya" })).not.toBeInTheDocument();
    expect(within(page).queryByRole("button", { name: "Bahan Belanjaan" })).not.toBeInTheDocument();
    expect(within(page).queryByRole("button", { name: "Tambah Belanja" })).not.toBeInTheDocument();
  });

  it("goes from a Catat Masak short of bahan baku to Tambah Belanja with them picked", async () => {
    const beras = { id: 3, name: "Beras", unit: "gr", stock: 0, averageCost: 13, status: "HARUS ORDER" };
    api.getStockItems.mockResolvedValue({ data: { data: [beras] } });
    api.getSemiItems.mockResolvedValue({
      data: {
        data: [
          {
            id: 20,
            name: "Nasi",
            unit: "porsi",
            stock: 0,
            components: [{ stockItemId: 3, name: "Beras", unit: "gr", quantity: 500, unitCost: 13, cost: 6500 }],
          },
        ],
      },
    });
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    fireEvent.click(screen.getByRole("button", { name: /^Stok Bahan/ }));
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Catat Masak" }));
    fireEvent.click(screen.getByRole("button", { name: "Belanja Bahan Kurang" }));

    expect(screen.getByRole("heading", { name: "Pengeluaran" })).toBeInTheDocument();
    const form = screen.getByRole("dialog");
    expect(form).toHaveTextContent("Tambah Belanja");
    expect(form.querySelector('select[aria-label="Pilih bahan baku"]')).toHaveValue("3");

    // Opening Pengeluaran from its menu starts without them.
    fireEvent.click(screen.getByRole("button", { name: /^Stok Bahan/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Pengeluaran/ }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("goes from a recipe bahan the menu form does not find to its Tambah form at Stok Bahan, and stays there on Batal", async () => {
    api.getCategories.mockResolvedValue({ data: { data: [{ id: 1, name: "Kopi", isActive: true }] } });
    api.getMenuItems.mockResolvedValue({ data: { data: [] } });
    api.getStockItems.mockResolvedValue({
      data: { data: [{ id: 1, name: "Susu Segar", unit: "ml", stock: 10, status: "AMAN" }] },
    });
    api.getSemiItems.mockResolvedValue({ data: { data: [{ id: 5, name: "Nasi", unit: "porsi", stock: 0 }] } });
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    const openRecipeSearch = async (kind, term) => {
      fireEvent.click(screen.getByRole("button", { name: "Menu" }));
      fireEvent.click(await screen.findByRole("button", { name: "Menu Items" }));
      fireEvent.click(await screen.findByRole("button", { name: "Tambah Menu" }));
      fireEvent.click(within(screen.getByText("Komposisi Bahan").parentElement).getByRole("button", { name: "Tambah" }));
      fireEvent.click(within(screen.getByRole("group", { name: "Jenis bahan" })).getByRole("button", { name: kind }));
      const picker = screen.getByLabelText("Stok bahan");
      await waitFor(() => expect(picker.options.length).toBeGreaterThan(1));
      act(() => {
        $(picker).select2("open");
        $(document.querySelector(".select2-search__field")).val(term).trigger("input");
      });
      fireEvent.click(await screen.findByRole("button", { name: `Buat ${kind}` }));
    };

    // Bahan baku: Stok Bahan → Bahan Baku with Tambah Bahan; the menu form is left.
    await openRecipeSearch("Bahan Baku", "Kemiri");
    const form = await screen.findByRole("form", { name: "Form tambah bahan" });
    expect(within(form).getByPlaceholderText("Contoh: Cabe Rawit")).toHaveValue("Kemiri");
    expect(screen.queryByText("Komposisi Bahan")).not.toBeInTheDocument();
    fireEvent.click(within(form).getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("form", { name: "Form tambah bahan" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bahan Baku" })).toBeInTheDocument();
    expect(screen.queryByText("Komposisi Bahan")).not.toBeInTheDocument();

    // Bahan olahan: Stok Bahan → Bahan Olahan with Tambah Bahan Olahan.
    await openRecipeSearch("Bahan Olahan", "Sambal");
    const semiForm = await screen.findByRole("form", { name: "Form bahan olahan" });
    expect(within(semiForm).getByRole("textbox", { name: "Nama" })).toHaveValue("Sambal");
    fireEvent.click(within(semiForm).getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("form", { name: "Form bahan olahan" })).not.toBeInTheDocument();
    expect(screen.queryByText("Komposisi Bahan")).not.toBeInTheDocument();

    // Opening Stok Bahan from its menu starts without a form.
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: /^Stok Bahan/ }));
    expect(screen.queryByRole("form", { name: "Form tambah bahan" })).not.toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Form bahan olahan" })).not.toBeInTheDocument();
  });

  it("keeps Ringkasan and Menu Paling Laku under Metrik", async () => {
    api.getMenuItems.mockResolvedValue({ data: { data: [] } });
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    const views = screen.getByRole("group", { name: "Jenis metrik" });
    expect(within(views).getByRole("button", { name: "Ringkasan" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Metrik", { selector: "p" })).toBeInTheDocument();

    fireEvent.click(within(views).getByRole("button", { name: "Menu Paling Laku" }));
    expect(screen.getByRole("heading", { name: "Menu Paling Laku" })).toBeInTheDocument();
    expect(screen.queryByText("Metrik", { selector: "p" })).not.toBeInTheDocument();
  });

  it("keeps the stamp card in Menu → Promo, disabled, without a loyalty key (Pengaturan → API)", async () => {
    api.getIntegrationStatus.mockResolvedValue({ data: { success: true, data: { loyalty: false } } });
    api.getMenuItems.mockResolvedValue({ data: { data: [] } });
    api.getCategories.mockResolvedValue({ data: { data: [] } });
    api.getLoyaltyProgram.mockClear();
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Promo" }));

    expect(await screen.findByRole("button", { name: "Tambah Promo" })).toBeInTheDocument();
    await waitFor(() => expect(api.getIntegrationStatus).toHaveBeenCalled());
    const card = await screen.findByRole("region", { name: "Stamp Card" });
    expect(within(card).getByText("Loyalty nonaktif: aktifkan di Pengaturan → API.")).toBeInTheDocument();
    expect(within(card).getByRole("switch", { name: "Stamp Card" })).toBeDisabled();
    expect(within(card).queryByRole("button", { name: "Riwayat" })).not.toBeInTheDocument();
    expect(api.getLoyaltyProgram).not.toHaveBeenCalled();
    // No loyalty, no Member Stamp Card menu.
    expect(menuNames()).toEqual(["Metrik", "Stok Bahan", "Pengeluaran", "Gap Rekening", "Menu", "Rekap", "Pengaturan"]);
    api.getIntegrationStatus.mockResolvedValue({ data: { success: true, data: { loyalty: true } } });
  });

  it("opens Gap Rekening for an admin", async () => {
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    expect(api.getPaymentSourceGap).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Gap Rekening" }));
    expect(screen.getByRole("heading", { name: "Gap Rekening" })).toBeInTheDocument();
    expect(await screen.findByText("Belum ada rekening.")).toBeInTheDocument();
  });

  it("opens Menu Items straight from Menu, with Promo next to it holding the stamp card", async () => {
    api.getMenuItems.mockResolvedValue({ data: { data: [] } });
    api.getCategories.mockResolvedValue({ data: { data: [] } });
    api.getLoyaltyProgram.mockResolvedValue({
      data: { success: true, data: { code: "stamp_card", name: "Stamp Card", active: true, rules: {}, rewards: [] } },
    });
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));

    // One switch only: no Daftar Menu / Program Promo above it.
    expect(screen.queryByRole("group", { name: "Jenis menu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Program Promo" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Menu Management" })).toBeInTheDocument();
    const data = screen.getByRole("group", { name: "Jenis data menu" });
    expect(within(data).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Menu Items",
      "Promo",
      "Categories",
    ]);
    expect(within(data).getByRole("button", { name: "Menu Items" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("region", { name: "Stamp Card" })).not.toBeInTheDocument();

    fireEvent.click(within(data).getByRole("button", { name: "Promo" }));
    expect(await screen.findByRole("region", { name: "Stamp Card" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Tambah Promo" })).toBeInTheDocument();

    // Not under Pengaturan any more.
    fireEvent.click(screen.getByRole("button", { name: "Pengaturan" }));
    expect(screen.queryByRole("button", { name: "Stamp Card" })).not.toBeInTheDocument();
  });

  it("opens Member Stamp Card on its own menu: Member, Stamp Masuk and Hadiah", async () => {
    api.getLoyaltyMembers.mockResolvedValue({
      data: { success: true, data: { data: [], meta: { page: 1, per_page: 20, total: 0, last_page: 1 } } },
    });
    renderWithProviders(<Dashboard />, { preloadedState: user("Admin") });
    fireEvent.click(await screen.findByRole("button", { name: "Member Stamp Card" }));

    const page = await screen.findByRole("region", { name: "Member Stamp Card" });
    const tabs = within(page).getByRole("group", { name: "Jenis data stamp card" });
    expect(within(tabs).getAllByRole("button").map((button) => button.textContent)).toEqual(["Member", "Stamp Masuk", "Hadiah"]);
    expect(within(tabs).getByRole("button", { name: "Member" })).toHaveAttribute("aria-pressed", "true");
    expect(await within(page).findByText("Belum ada member.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("hides Metrik and Pengeluaran from kasir, who open on Stok Bahan and ask nothing of them", async () => {
    api.getPurchaseDrafts.mockClear();
    api.getSupplyPurchaseDrafts.mockClear();
    renderWithProviders(<Dashboard />, { preloadedState: user("Cashier") });
    expect(await screen.findByRole("button", { name: "Member Stamp Card" })).toBeInTheDocument();
    expect(menuNames().map((name) => name.replace(/\s*\d+$/, ""))).toEqual(["Stok Bahan", "Menu", "Member Stamp Card", "Rekap"]);
    expect(screen.getByRole("button", { name: /^Stok Bahan/ })).toHaveAttribute("aria-current", "page");
    expect(api.getPurchaseDrafts).not.toHaveBeenCalled();
    expect(api.getSupplyPurchaseDrafts).not.toHaveBeenCalled();
  });
});
