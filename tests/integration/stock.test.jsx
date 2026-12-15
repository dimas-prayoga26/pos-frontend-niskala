import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import $ from "jquery";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import { StockManagement } from "../../src/features/inventory";
import StockCogsDialog from "../../src/features/inventory/components/stock/StockCogsDialog";
import * as receiptImages from "../../src/features/inventory/utils/receiptImages";
import { getJakartaDateKey } from "../../src/shared/lib/dates";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  addSemiItem: vi.fn(),
  addStockItem: vi.fn(),
  deleteSemiItem: vi.fn(),
  deleteSemiProduction: vi.fn(),
  deleteSemiWaste: vi.fn(),
  deleteStockItem: vi.fn(),
  deleteStockOpname: vi.fn(),
  deleteStockWaste: vi.fn(),
  getMerks: vi.fn(),
  getPurchases: vi.fn(),
  getSemiItems: vi.fn(),
  getSemiProductions: vi.fn(),
  getShoppingSuppliers: vi.fn(),
  getStockItemUsage: vi.fn(),
  getStockItems: vi.fn(),
  getStockLastUsed: vi.fn(),
  getStockOpnames: vi.fn(),
  getStockUsageHistory: vi.fn(),
  getStockWastes: vi.fn(),
  getSupplyItems: vi.fn(),
  recordSemiProduction: vi.fn(),
  recordSemiWaste: vi.fn(),
  recordStockOpname: vi.fn(),
  recordStockWaste: vi.fn(),
  saveSemiStandard: vi.fn(),
  updateStockCogs: vi.fn(),
  updateStockItem: vi.fn(),
}));

// jsdom cannot decode images: bukti foto are sent as picked.
vi.mock("../../src/features/inventory/utils/receiptImages", async (importOriginal) => ({
  ...(await importOriginal()),
  compressReceiptImage: vi.fn(),
}));

const photo = (name) => new File(["x"], name, { type: "image/jpeg" });

// A write-off of Nasi as Riwayat Kerugian lists it.
const semiWaste = (id, overrides = {}) => ({
  id,
  kind: "semi",
  itemId: 20,
  semiItemId: 20,
  itemName: "Nasi",
  wasteDate: "2026-10-28",
  unit: "porsi",
  note: "",
  userName: "Admin",
  createdAt: "2026-10-28 10:00:00",
  photos: [],
  ...overrides,
});

const stockItem = (id, overrides = {}) => ({
  id,
  name: `Bahan ${String(id).padStart(2, "0")}`,
  category: "Umum",
  unit: "pcs",
  stock: 10,
  minimumStock: 2,
  averageCost: 1000,
  stockValue: 10000,
  supplier: "",
  isUnlimited: false,
  status: "AMAN",
  ...overrides,
});

// Bahan olahan made from "Bahan 03" (1 pcs per recipe), served by its
// own endpoint and never listed under Bahan Baku.
const nasi = stockItem(20, {
  name: "Nasi",
  category: "Olahan",
  unit: "porsi",
  stock: 78,
  minimumStock: 0,
  averageCost: 875,
  stockValue: 68250,
  portionSize: 150,
  yieldQuantity: 16,
  recipeCost: 1000,
  components: [{ stockItemId: 3, name: "Bahan 03", unit: "pcs", quantity: 1, unitCost: 1000, cost: 1000 }],
  lastProduction: { id: 7, producedAt: "2026-10-28 08:00:00", batchQuantity: 5, portionQuantity: 80, cost: 70000, unitCost: 875 },
});

const items = [
  stockItem(1, { name: "Susu Segar", unit: "ml", stock: 800, averageCost: 25.61, stockValue: 20488, supplier: "Toko Susu", status: "HAMPIR HABIS", isRecipeIngredient: true }),
  stockItem(2, { name: "Air Galon", isUnlimited: true, status: "BEBAS STOK", isRecipeIngredient: false }),
  ...Array.from({ length: 10 }, (_, index) => stockItem(index + 3)),
];
// From the rekap import: bought and stocked by the galon.
const asAdmin = { user: { _id: 1, name: "Admin", email: "a", phone: "1", role: "Admin", isAuth: true } };
const asCashier = { user: { ...asAdmin.user, role: "Cashier" } };
const rowOf = (name) => screen.getByText(name).closest("tr");
const findRow = async (name) => (await screen.findByText(name)).closest("tr");
// A Bahan Baku row's actions sit behind its "⋮" (the menu is on document.body).
const rowMenu = (row) => {
  fireEvent.click(within(row).getByRole("button", { name: /^Aksi / }));
  return screen.getByRole("menu");
};
const rowAction = (row, name) => within(rowMenu(row)).getByRole("menuitem", { name });
const rowActions = (row) => {
  const names = within(rowMenu(row)).getAllByRole("menuitem").map((item) => item.textContent);
  fireEvent.keyDown(document, { key: "Escape" });
  return names;
};
// Select2 pickers: the hidden <select> holds the options; picking one is a select2:select event.
const optionNames = (select) => Array.from(select.options).map((option) => option.textContent);
const pick = (select, id, text) =>
  act(() => {
    $(select).val(id).trigger($.Event("select2:select", { params: { data: { id, text } } }));
  });

describe("stock management", () => {
  beforeEach(() => {
    api.getStockItems.mockResolvedValue({ data: { data: items } });
    api.getSemiItems.mockResolvedValue({ data: { data: [nasi] } });
    api.getStockWastes.mockResolvedValue({ data: { data: { wastes: [], dailyTotals: [] } } });
    api.getStockOpnames.mockResolvedValue({ data: { data: { opnames: [], dailyTotals: [] } } });
    receiptImages.compressReceiptImage.mockImplementation(async (file) => file);
    URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
    URL.revokeObjectURL = vi.fn();
    api.getPurchases.mockResolvedValue({ data: { data: { purchases: [], itemGroups: [], total: 0 } } });
    api.getShoppingSuppliers.mockResolvedValue({ data: { data: [] } });
    api.getMerks.mockResolvedValue({ data: { data: [] } });
    api.getStockItemUsage.mockResolvedValue({ data: { data: [] } });
    api.getStockLastUsed.mockResolvedValue({ data: { data: [] } });
  });

  it("counts a bahan baku in Penyesuaian Stok → Stock Opname, the selisih at its value", async () => {
    api.recordStockOpname.mockResolvedValue({ data: { success: true, message: "Stock opname disimpan." } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    fireEvent.click(rowAction(await findRow("Susu Segar"), "Penyesuaian Stok"));
    const dialog = screen.getByRole("form", { name: "Form penyesuaian stok" });
    const modes = within(dialog).getByRole("group", { name: "Jenis penyesuaian" });
    // With stock on hand it opens on Buang.
    expect(within(modes).getByRole("button", { name: "Buang" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(modes).getByRole("button", { name: "Stock Opname" }));
    expect(within(modes).getByRole("button", { name: "Stock Opname" })).toHaveAttribute("aria-pressed", "true");
    expect(dialog).toHaveTextContent("Stok fisik (ml)");
    expect(dialog).not.toHaveTextContent("Foto bukti");

    const count = within(dialog).getByPlaceholderText("Hasil hitung di gudang");
    const selisih = within(dialog).getByLabelText("Selisih");
    const save = within(dialog).getByRole("button", { name: "Simpan" });
    expect(save).toBeDisabled();
    fireEvent.change(count, { target: { value: "abc" } });
    expect(selisih).toHaveTextContent("Isi angka 0 atau lebih");
    expect(save).toBeDisabled();
    fireEvent.change(count, { target: { value: "800" } });
    expect(selisih).toHaveTextContent("Sama dengan sistem");
    // 100 of 800 ml worth Rp 20.488: Rp 2.561 gone.
    fireEvent.change(count, { target: { value: "700" } });
    expect(selisih).toHaveTextContent("kurang 100 ml · -Rp 2.561");
    fireEvent.change(within(dialog).getByPlaceholderText("Opsional"), { target: { value: "opname mingguan" } });
    fireEvent.click(save);

    await waitFor(() =>
      expect(api.recordStockOpname.mock.calls[0][0]).toEqual({
        kind: "raw",
        counts: [{ itemId: 1, actualStock: 700 }],
        note: "opname mingguan",
      })
    );
    expect(await screen.findByText("Stock opname disimpan.")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Form penyesuaian stok" })).not.toBeInTheDocument();
  });

  it("opens Penyesuaian Stok of a stock at 0 or below on Stock Opname, nothing to throw away", async () => {
    api.getStockItems.mockResolvedValue({
      data: { data: [stockItem(5, { name: "Box", stock: -1, stockValue: 0, averageCost: 1028, status: "HARUS ORDER" })] },
    });
    api.recordStockOpname.mockResolvedValue({ data: { success: true, message: "Stock opname disimpan." } });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    const button = rowAction(await findRow("Box"), "Penyesuaian Stok");
    expect(button).toBeEnabled();
    fireEvent.click(button);
    const dialog = screen.getByRole("form", { name: "Form penyesuaian stok" });
    expect(dialog).toHaveTextContent("Sisa stok: -1 pcs");
    const modes = within(dialog).getByRole("group", { name: "Jenis penyesuaian" });
    expect(within(modes).getByRole("button", { name: "Stock Opname" })).toHaveAttribute("aria-pressed", "true");

    // 30 counted: 31 more than the system, at the latest cost.
    fireEvent.change(within(dialog).getByPlaceholderText("Hasil hitung di gudang"), { target: { value: "30" } });
    expect(within(dialog).getByLabelText("Selisih")).toHaveTextContent("lebih 31 pcs · +Rp 30.840");

    fireEvent.click(within(modes).getByRole("button", { name: "Buang" }));
    expect(dialog).toHaveTextContent("Stok habis, tidak ada yang bisa dibuang.");
    expect(within(dialog).getByPlaceholderText("Contoh: 5")).toBeDisabled();
    expect(within(dialog).getByRole("button", { name: "Simpan" })).toBeDisabled();

    fireEvent.click(within(modes).getByRole("button", { name: "Stock Opname" }));
    fireEvent.change(within(dialog).getByPlaceholderText("Hasil hitung di gudang"), { target: { value: "30" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.recordStockOpname.mock.calls[0][0]).toEqual({
        kind: "raw",
        counts: [{ itemId: 5, actualStock: 30 }],
        note: "",
      })
    );
  });

  it("counts bahan olahan in portions", async () => {
    api.recordStockOpname.mockResolvedValue({ data: { success: true, message: "Stock opname disimpan." } });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(within(await findRow("Nasi")).getByRole("button", { name: "Penyesuaian Stok" }));
    const dialog = screen.getByRole("form", { name: "Form penyesuaian stok" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Stock Opname" }));
    expect(dialog).toHaveTextContent("Stok fisik (porsi)");
    // 3 of 78 portions worth Rp 68.250: Rp 2.625.
    fireEvent.change(within(dialog).getByPlaceholderText("Hasil hitung di gudang"), { target: { value: "75" } });
    expect(within(dialog).getByLabelText("Selisih")).toHaveTextContent("kurang 3 porsi · -Rp 2.625");
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(api.recordStockOpname.mock.calls[0][0]).toEqual({
        kind: "semi",
        counts: [{ itemId: 20, actualStock: 75 }],
        note: "",
      })
    );
  });

  it("lists the Riwayat Opname of its tab and lets admins undo the latest count of an item", async () => {
    const today = getJakartaDateKey();
    const opname = (id, itemId, itemName, systemStock, actualStock, cost, unit = "ml") => ({
      id,
      kind: "raw",
      itemId,
      itemName,
      opnameDate: today,
      systemStock,
      actualStock,
      difference: systemStock - actualStock,
      unit,
      cost,
      note: "",
      userName: "Kasir",
      createdAt: `${today} 09:00:00`,
    });
    api.getStockOpnames.mockResolvedValue({
      data: {
        data: {
          opnames: [
            opname(5, 1, "Susu Segar", 700, 650, 1280),
            opname(4, 3, "Bahan 03", 10, 12, -2000, "pcs"),
            opname(3, 1, "Susu Segar", 800, 700, 2561),
          ],
          dailyTotals: [{ date: today, cost: 1841, entries: 3 }],
        },
      },
    });
    api.deleteStockOpname.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Opname" }));
    const history = screen.getByRole("region", { name: "Riwayat opname" });
    await waitFor(() => expect(api.getStockOpnames).toHaveBeenCalledWith({ kind: "raw" }));
    const rows = await within(history).findAllByText("Susu Segar");
    expect(rows[0].closest("tr")).toHaveTextContent("700 ml650 mlkurang 50 ml");
    expect(within(history).getByText("Bahan 03").closest("tr")).toHaveTextContent("lebih 2 pcs");
    expect(within(history).getByText("Bahan 03").closest("tr")).toHaveTextContent("+Rp 2.000");
    expect(within(history).getByRole("list", { name: "Total nilai selisih" })).toHaveTextContent("Hari ini-Rp 1.841");

    // Only the latest count of each item can be undone.
    expect(within(rows[1].closest("tr")).queryByRole("button", { name: "Batalkan" })).not.toBeInTheDocument();
    fireEvent.click(within(rows[0].closest("tr")).getByRole("button", { name: "Batalkan" }));
    fireEvent.click(within(history).getByRole("button", { name: "Ya, batalkan" }));
    await waitFor(() => expect(api.deleteStockOpname.mock.calls[0][0]).toEqual({ kind: "raw", id: 5 }));

    fireEvent.click(within(history).getByRole("button", { name: "Kembali" }));
    expect(await findRow("Susu Segar")).toBeInTheDocument();

    // Bahan Olahan has its own.
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Riwayat Opname" }));
    await waitFor(() => expect(api.getStockOpnames).toHaveBeenCalledWith({ kind: "semi" }));
  });

  it("has no Lainnya tab: barang Lainnya are seen in Belanja", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    expect(screen.getByRole("button", { name: "Bahan Baku" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Bahan Olahan" })).toBeInTheDocument();
    // Riwayat Kerugian is a button inside the tab's panel, not a tab.
    const tabs = screen.getByRole("button", { name: "Bahan Baku" }).parentElement;
    expect(within(tabs).queryByRole("button", { name: "Riwayat Kerugian" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Lainnya" })).not.toBeInTheDocument();
    expect(api.getSupplyItems).not.toHaveBeenCalled();
  });

  it("lists stock with status, value and cost per unit, paginated and searchable", async () => {
    // Susu Segar was bought in two merk, Bahan 03 in one.
    api.getMerks.mockResolvedValue({
      data: {
        data: [
          { id: 1, name: "Greenfields", rawItemIds: [1], supplyItemIds: [] },
          { id: 2, name: "Ultra", rawItemIds: [1, 3], supplyItemIds: [] },
        ],
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    const milk = await findRow("Susu Segar");
    // Four cards above the table: Total Nilai Aset of every bahan baku
    // (20.488 + 10 × 10.000; Bebas Stok adds none), then three "Segera hadir".
    const summary = screen.getByRole("region", { name: "Ringkasan Bahan Baku" });
    expect(summary.children).toHaveLength(4);
    expect(summary.children[0]).toHaveTextContent(/^Total Nilai AsetRp\s120\.488$/);
    expect(summary.children[1]).toHaveTextContent(/^Segera hadir$/);
    // The merk sits under the bahan's name (no Merk column, no toko); Satuan
    // after Stok, no Bahan Resep column.
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Bahan", "Kategori", "Stok", "Satuan", "Terakhir Dipakai", "Nilai Asset", "COGS Sekarang", "Minimum", "Status", "Aksi",
    ]);
    await waitFor(() => expect(milk.cells[0]).toHaveTextContent(/^Susu SegarGreenfields, Ultra$/));
    expect(rowOf("Bahan 03").cells[0]).toHaveTextContent(/^Bahan 03Ultra$/);
    expect(rowOf("Air Galon").cells[0]).toHaveTextContent(/^Air Galon$/);
    expect(milk.cells[2]).toHaveTextContent(/^800$/);
    expect(milk.cells[3]).toHaveTextContent(/^ml$/);
    expect(milk).not.toHaveTextContent("Toko Susu");
    expect(milk).toHaveTextContent("Rp 20.488");
    expect(milk).toHaveTextContent("Rp 26 / ml");
    expect(milk).toHaveTextContent("HAMPIR HABIS");
    expect(rowOf("Air Galon")).toHaveTextContent("Bebas Stok");
    // Bebas Stok has no asset value (its Rp 10.000 is not shown).
    expect(rowOf("Air Galon")).not.toHaveTextContent("Rp 10.000");
    // Not a Bahan Resep: no COGS.
    expect(milk.cells[6]).toHaveTextContent("Rp 26 / ml");
    expect(rowOf("Air Galon").cells[6]).toHaveTextContent(/^-$/);
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 - 10 of 12");
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 11 - 12 of 12");

    fireEvent.change(screen.getByPlaceholderText("Search stock"), { target: { value: "susu segar" } });
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 - 1 of 1");
    // The toko is no longer shown, so it does not match.
    fireEvent.change(screen.getByPlaceholderText("Search stock"), { target: { value: "toko susu" } });
    expect(screen.getByText("No stock data found")).toBeInTheDocument();

    // A merk finds the bahan bought in it.
    fireEvent.change(screen.getByPlaceholderText("Search stock"), { target: { value: "ultra" } });
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 - 2 of 2");

    fireEvent.change(screen.getByPlaceholderText("Search stock"), { target: { value: "zzz" } });
    expect(screen.getByText("No stock data found")).toBeInTheDocument();
    // The search does not change the total.
    expect(summary.children[0]).toHaveTextContent("Rp 120.488");
  });

  it("sums the Nilai Asset of Bahan Resep and Bukan Resep in Total Nilai Aset", async () => {
    api.getStockItems.mockResolvedValue({
      data: {
        data: [
          stockItem(40, { name: "Gula", stockValue: 15000, isRecipeIngredient: true }),
          stockItem(41, { name: "Sunlight", stockValue: 22500, isRecipeIngredient: false }),
        ],
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Sunlight");
    const total = screen.getByRole("region", { name: "Ringkasan Bahan Baku" }).children[0];
    expect(total).toHaveTextContent("Rp 37.500");
    fireEvent.click(screen.getByRole("button", { name: "Bukan Resep" }));
    expect(total).toHaveTextContent("Rp 37.500");
    // Only on the Bahan Baku tab.
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    expect(screen.queryByRole("region", { name: "Ringkasan Bahan Baku" })).not.toBeInTheDocument();
  });

  it("sets a bahan's own merk in Tambah and Edit Bahan, listed first under its name", async () => {
    api.getStockItems.mockResolvedValue({
      data: {
        data: [stockItem(40, { name: "Gula", merkId: 2, merkName: "Gulaku" }), stockItem(41, { name: "Teh" })],
      },
    });
    // Gula was bought in Rose Brand and in its own merk, Gulaku.
    api.getMerks.mockResolvedValue({
      data: {
        data: [
          { id: 1, name: "Rose Brand", rawItemIds: [40], supplyItemIds: [] },
          { id: 2, name: "Gulaku", rawItemIds: [40], supplyItemIds: [] },
          { id: 3, name: "Sosro", rawItemIds: [], supplyItemIds: [] },
        ],
      },
    });
    api.updateStockItem.mockResolvedValue({ data: { message: "Gula disimpan." } });
    api.addStockItem.mockResolvedValue({ status: 201, data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    const gula = await findRow("Gula");
    await waitFor(() => expect(gula.cells[0]).toHaveTextContent(/^GulaGulaku, Rose Brand$/));
    expect(rowOf("Teh").cells[0]).toHaveTextContent(/^Teh$/);

    // Edit Bahan shows its merk, the ones it was bought in first; clearing it sends null.
    fireEvent.click(rowAction(gula, "Edit"));
    const editForm = screen.getByRole("form", { name: "Form edit bahan" });
    const editMerk = within(editForm).getByLabelText("Merk");
    expect($(editMerk).val()).toBe("2");
    expect(Array.from(editMerk.querySelectorAll("optgroup")).map((group) => group.label)).toEqual([
      "Pernah dibeli",
      "Merk lain",
    ]);
    act(() => {
      $(editMerk).val("").trigger("select2:clear");
    });
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updateStockItem.mock.calls[0][0]).toEqual(
        expect.objectContaining({ stockItemId: 40, name: "Gula", merkId: null })
      )
    );
    expect(api.updateStockItem.mock.calls[0][0]).not.toHaveProperty("merkName");
    await waitFor(() => expect(screen.queryByRole("form", { name: "Form edit bahan" })).not.toBeInTheDocument());

    // Tambah Bahan with a merk typed in: the server creates it.
    fireEvent.click(screen.getByRole("button", { name: "Tambah Bahan" }));
    const addForm = screen.getByRole("form", { name: "Form tambah bahan" });
    fireEvent.change(within(addForm).getByPlaceholderText("Contoh: Cabe Rawit"), { target: { value: "Kopi Bubuk" } });
    const addMerk = within(addForm).getByLabelText("Merk");
    await act(async () => {
      $(addMerk).trigger(
        $.Event("select2:select", { params: { data: { id: "new:Kapal Api", text: "Kapal Api", newTag: true } } })
      );
    });
    pick(within(addForm).getByLabelText("Kategori"), "Umum", "Umum");
    fireEvent.click(within(addForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.addStockItem.mock.calls[0][0]).toEqual({
        name: "Kopi Bubuk",
        merkName: "Kapal Api",
        category: "Umum",
        unit: "gr",
        stock: 0,
        minimumStock: 0,
        isRecipeIngredient: true,
      })
    );
  });

  it("writes Stok and Minimum with Indonesian separators", async () => {
    api.getStockItems.mockResolvedValue({
      data: {
        data: [
          stockItem(30, { name: "Ayam", unit: "gr", stock: -2340, minimumStock: 1500, status: "HARUS ORDER" }),
          stockItem(31, { name: "Keju", unit: "kg", stock: 2.5, minimumStock: 0.25 }),
        ],
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    const chicken = await findRow("Ayam");
    expect(chicken.cells[2]).toHaveTextContent(/^-2\.340$/);
    expect(chicken.cells[7]).toHaveTextContent(/^1\.500$/);
    expect(rowOf("Keju").cells[2]).toHaveTextContent(/^2,5$/);
    expect(rowOf("Keju").cells[7]).toHaveTextContent(/^0,25$/);
  });

  it("lists the menus and bahan olahan using a bahan baku in the ⓘ by its name", async () => {
    api.getStockItemUsage.mockResolvedValue({
      data: {
        data: [
          { stockItemId: 1, menus: ["Cafe Latte", "Hot Cafe Latte"], semiItems: ["Saus Katsu"] },
          { stockItemId: 4, menus: Array.from({ length: 9 }, (_, index) => `Menu ${index + 1}`), semiItems: [] },
        ],
      },
    });
    // Cashiers see it too.
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    const milk = await findRow("Susu Segar");
    await waitFor(() => expect(api.getStockItemUsage).toHaveBeenCalled());
    const icon = within(milk.cells[0]).getByRole("button", { name: "Keterangan Susu Segar" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.mouseEnter(icon.parentElement);
    const tip = await screen.findByRole("tooltip");
    await waitFor(() => expect(within(tip).getAllByRole("list")).toHaveLength(2));
    const [menus, semis] = within(tip).getAllByRole("list");
    expect(within(menus).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Cafe Latte",
      "Hot Cafe Latte",
    ]);
    expect(within(semis).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Saus Katsu"]);
    expect(tip).toHaveTextContent("Dipakai di menu (2)");
    expect(tip).toHaveTextContent("Dipakai di bahan olahan (1)");
    fireEvent.mouseLeave(icon.parentElement);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    // A long list goes in two columns; a bahan in no recipe says so (focus opens it too).
    fireEvent.focus(within(rowOf("Bahan 04")).getByRole("button", { name: "Keterangan Bahan 04" }));
    expect(within(await screen.findByRole("tooltip")).getByRole("list")).toHaveClass("columns-2");
    fireEvent.blur(within(rowOf("Bahan 04")).getByRole("button", { name: "Keterangan Bahan 04" }));
    fireEvent.focus(within(rowOf("Bahan 03")).getByRole("button", { name: "Keterangan Bahan 03" }));
    expect(await screen.findByRole("tooltip")).toHaveTextContent(/^Belum dipakai di menu\.$/);
  });

  it("shows a bahan baku's Terakhir Dipakai and, from it or the ⋮, its Riwayat Pakai with the stock left each day", async () => {
    const thisYear = getJakartaDateKey().slice(0, 4);
    api.getStockLastUsed.mockResolvedValue({
      data: {
        data: [
          { stockItemId: 1, date: `${thisYear}-12-11`, quantity: 400 },
          { stockItemId: 3, date: "2025-09-04", quantity: 2 },
        ],
      },
    });
    api.getStockUsageHistory.mockImplementation(async (id) => ({
      data: {
        data:
          id === 1
            ? {
                stockItemId: 1,
                name: "Susu Segar",
                unit: "ml",
                stock: 800,
                isUnlimited: false,
                history: [
                  { date: `${thisYear}-12-11`, quantity: 400, cost: 10244, stockAfter: 800 },
                  { date: `${thisYear}-12-09`, quantity: 1250.5, cost: 32012.5, stockAfter: -2340 },
                ],
              }
            : { stockItemId: id, name: "Bahan 04", unit: "pcs", stock: 10, isUnlimited: false, history: [] },
      },
    }));
    // Cashiers see it too.
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    const milk = await findRow("Susu Segar");
    await waitFor(() => expect(milk.cells[4]).toHaveTextContent(/^11 Des$/));
    // Another year shows its year; never used: "-".
    expect(rowOf("Bahan 03").cells[4]).toHaveTextContent(/^4 Sep 2025$/);
    expect(rowOf("Bahan 04").cells[4]).toHaveTextContent(/^-$/);

    fireEvent.click(within(milk.cells[4]).getByRole("button", { name: "Riwayat pakai Susu Segar" }));
    const dialog = await screen.findByRole("dialog", { name: "Riwayat pakai Susu Segar" });
    expect(api.getStockUsageHistory).toHaveBeenCalledWith(1);
    await waitFor(() => expect(within(dialog).getAllByRole("row")).toHaveLength(3));
    expect(within(dialog).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Tanggal",
      "Terpakai",
      "Sisa Stok",
    ]);
    expect(
      within(dialog).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))
    ).toEqual([
      [`11 Desember ${thisYear}`, "400 ml", "800 ml"],
      [`9 Desember ${thisYear}`, "1.250,5 ml", "-2.340 ml"],
    ]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // The ⋮ opens it too, even for a bahan never used.
    fireEvent.click(rowAction(rowOf("Bahan 04"), "Riwayat Pakai"));
    const empty = await screen.findByRole("dialog", { name: "Riwayat pakai Bahan 04" });
    expect(await within(empty).findByText("Belum pernah dipakai.")).toBeInTheDocument();
    expect(api.getStockUsageHistory).toHaveBeenCalledWith(4);
  });

  it("has no Tambah Stok: a new bahan baku comes from Tambah Belanja", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    expect(screen.queryByRole("button", { name: "Tambah Stok" })).not.toBeInTheDocument();
  });

  it("hides Ubah and Konversi Satuan on Bahan Baku but keeps Hapus", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    const row = await findRow("Susu Segar");
    expect(within(row).queryByRole("button", { name: /Konversi/i })).not.toBeInTheDocument();
    expect(rowActions(row)).toEqual(["Penyesuaian Stok", "Riwayat Pakai", "Edit", "Hapus"]);
  });

  // The COGS dialog stays for when Ubah is shown again.
  it("recomputes COGS from a package price and saves it", async () => {
    const onSave = vi.fn();
    render(<StockCogsDialog item={items[0]} onSave={onSave} onCancel={vi.fn()} isSaving={false} />);
    const dialog = screen.getByText("Ubah COGS Awal").closest("form");
    expect(within(dialog).getByPlaceholderText("Contoh: 800 ml")).toHaveValue("800");
    expect(within(dialog).getByPlaceholderText("Contoh: 169000")).toHaveValue("20.488");

    fireEvent.change(within(dialog).getByPlaceholderText("Contoh: 800 ml"), { target: { value: "1000" } });
    fireEvent.change(within(dialog).getByPlaceholderText("Contoh: 169000"), { target: { value: "30.000" } });
    expect(dialog).toHaveTextContent("Rp 24.000 - Rp 30 / ml");
    fireEvent.change(within(dialog).getByPlaceholderText("Contoh: Setup COGS Awal"), { target: { value: "Setup" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));

    expect(onSave).toHaveBeenCalledWith({ averageCost: 30, supplier: "Setup" });
  });

  it("rejects an invalid package quantity", async () => {
    const onSave = vi.fn();
    renderWithProviders(<StockCogsDialog item={items[1]} onSave={onSave} onCancel={vi.fn()} isSaving={false} />);
    const dialog = screen.getByText("Ubah COGS Awal").closest("form");
    fireEvent.change(within(dialog).getByPlaceholderText("Contoh: 800 pcs"), { target: { value: "0" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));

    expect(await screen.findByText("Gramasi kemasan tidak valid.")).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("deletes after confirmation and hides admin actions from cashiers", async () => {
    api.deleteStockItem.mockResolvedValue({ data: { success: true } });
    const { unmount } = renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    // Bebas Stok: nothing to adjust.
    expect(rowActions(await findRow("Air Galon"))).toEqual(["Riwayat Pakai", "Edit", "Hapus"]);
    fireEvent.click(rowAction(rowOf("Air Galon"), "Hapus"));
    expect(screen.getByText("Hapus bahan?").parentElement).toHaveTextContent("Bahan Air Galon akan dihapus dari daftar stok.");
    fireEvent.click(within(screen.getByText("Hapus bahan?").parentElement).getByRole("button", { name: "Hapus" }));
    await waitFor(() => expect(api.deleteStockItem.mock.calls[0][0]).toBe(2));
    unmount();

    renderWithProviders(<StockManagement />, { preloadedState: asCashier });
    await screen.findByText("Air Galon");
    expect(screen.queryByRole("button", { name: "Ubah" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tambah Stok" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hapus" })).not.toBeInTheDocument();
    // Kasir may only throw bahan away and see its Riwayat Pakai; Bebas Stok
    // has nothing to throw away.
    expect(rowActions(rowOf("Susu Segar"))).toEqual(["Penyesuaian Stok", "Riwayat Pakai"]);
    expect(rowActions(rowOf("Air Galon"))).toEqual(["Riwayat Pakai"]);
  });

  it("filters by Bahan Resep, sets it in Edit, and offers only bahan resep to a bahan olahan", async () => {
    api.updateStockItem.mockResolvedValue({ data: { message: "Bahan berhasil diubah." } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();

    const filters = screen.getByRole("group", { name: "Filter Bahan Resep" });
    fireEvent.click(within(filters).getByRole("button", { name: "Bukan Resep" }));
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 - 1 of 1");
    expect(screen.queryByText("Susu Segar")).not.toBeInTheDocument();
    // Bahan without the flag (older data) count as bahan resep.
    fireEvent.click(within(filters).getByRole("button", { name: "Bahan Resep" }));
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 - 10 of 11");
    expect(screen.queryByText("Air Galon")).not.toBeInTheDocument();
    fireEvent.click(within(filters).getByRole("button", { name: "Semua" }));
    expect(screen.getByText(/^Showing/)).toHaveTextContent("Showing 1 - 10 of 12");

    // Bahan Resep is set in Edit (⋮ → Edit); the filter chips read the same.
    fireEvent.click(rowAction(rowOf("Susu Segar"), "Edit"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    const editForm = screen.getByRole("form", { name: "Form edit bahan" });
    const recipeUse = within(editForm).getByRole("group", { name: "Bahan Resep" });
    expect(within(recipeUse).getByRole("button", { name: "Ya" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(recipeUse).getByRole("button", { name: "Tidak" }));
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updateStockItem.mock.calls[0][0]).toEqual(
        expect.objectContaining({ stockItemId: 1, name: "Susu Segar", isRecipeIngredient: false })
      )
    );

    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah Bahan Olahan" }));
    const dialog = screen.getByRole("form", { name: "Form bahan olahan" });
    const ingredient = within(dialog).getByLabelText("Bahan 1");
    await waitFor(() => expect(optionNames(ingredient)).toContain("Susu Segar"));
    expect(optionNames(ingredient)).not.toContain("Air Galon");
    // A searchable picker that shows at most 5 matches.
    const sorter = $(ingredient).data("select2").options.get("sorter");
    expect(sorter(Array.from({ length: 8 }, (_, id) => ({ id })))).toHaveLength(5);
  });

  it("lists bahan olahan in their own tab, not under Bahan Baku", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    expect(screen.queryByText("Nasi")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    const row = rowOf("Nasi");
    expect(row).toHaveTextContent("Tahan lama");
    expect(row).toHaveTextContent("Bahan: Bahan 03");
    expect(row).not.toHaveTextContent("1x masak");
    expect(row).not.toHaveTextContent("150 gr");
    expect(row).toHaveTextContent("80 porsi");
    // Recounting leftover portions (Sesuaikan) is not offered.
    expect(within(row).queryByRole("button", { name: "Sesuaikan" })).not.toBeInTheDocument();
    // The last cooking's cost per portion; COGS Sekarang is the same (no older portions left).
    expect(row).toHaveTextContent("COGS Rp 875 / porsi");
    expect(row).not.toHaveTextContent("ada sisa masak sebelumnya");
    expect(row).toHaveTextContent("78 porsi");
    // No minimum stock: a status shows only once the stock is empty.
    expect(row).not.toHaveTextContent("AMAN");
    expect(row).toHaveTextContent("Rp 68.250");
    expect(row).toHaveTextContent("Rp 875 / porsi");

    // Deleting goes to the semi item endpoint, not the bahan baku one.
    api.deleteSemiItem.mockResolvedValue({ data: { success: true } });
    fireEvent.click(within(row).getByRole("button", { name: "Hapus" }));
    fireEvent.click(within(screen.getByText("Hapus bahan?").parentElement).getByRole("button", { name: "Hapus" }));
    await waitFor(() => expect(api.deleteSemiItem.mock.calls[0][0]).toBe(20));
    expect(api.deleteStockItem).not.toHaveBeenCalled();
  });

  it("sets no pengganti in Stok: a menu's Pilihan is set in its Komposisi Bahan", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });
    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));

    const row = await findRow("Nasi");
    expect(within(row).queryByRole("button", { name: "Pengganti" })).not.toBeInTheDocument();
    expect(row).not.toHaveTextContent("Pengganti");
  });

  it("marks a bahan olahan with no portions left as HARUS MASAK", async () => {
    api.getSemiItems.mockResolvedValue({ data: { data: [{ ...nasi, stock: 0, stockValue: 0, status: "HARUS MASAK" }] } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    expect(rowOf("Nasi")).toHaveTextContent("0 porsiHARUS MASAK");
  });

  it("adds a bahan baku without stock from Tambah Bahan (admins only)", async () => {
    api.addStockItem.mockResolvedValue({ status: 201, data: { success: true } });
    const { unmount } = renderWithProviders(<StockManagement />, { preloadedState: asCashier });
    await findRow("Susu Segar");
    expect(screen.queryByRole("button", { name: "Tambah Bahan" })).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });
    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Tambah Bahan" }));
    const save = screen.getByRole("button", { name: "Simpan" });

    fireEvent.click(save);
    expect(await screen.findByText("Nama bahan wajib diisi.")).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Contoh: Cabe Rawit"), { target: { value: "  Cabe   Rawit " } });
    fireEvent.click(save);
    expect(await screen.findByText("Kategori wajib dipilih.")).toBeInTheDocument();

    // Kategori from the bahan already listed; satuan starts at gr.
    const category = screen.getByLabelText("Kategori");
    await waitFor(() => expect(optionNames(category)).toContain("Umum"));
    pick(category, "Umum", "Umum");
    expect(optionNames(screen.getByLabelText("Satuan"))).toEqual(["", "gr", "pcs", "ml"]);
    fireEvent.change(screen.getByPlaceholderText("0 gr"), { target: { value: "0,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Tidak" }));
    fireEvent.click(save);

    await waitFor(() =>
      expect(api.addStockItem.mock.calls[0][0]).toEqual({
        name: "Cabe Rawit",
        category: "Umum",
        unit: "gr",
        stock: 0,
        minimumStock: 0.5,
        isRecipeIngredient: false,
      })
    );
    expect(await screen.findByText("Bahan berhasil ditambahkan.")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByPlaceholderText("Contoh: Cabe Rawit")).not.toBeInTheDocument());
  });

  it("makes a bahan baku the bahan olahan search does not find, then comes back with it picked", async () => {
    const cabe = stockItem(99, { name: "Cabe Rawit", category: "Umum", unit: "gr", stock: 0, isRecipeIngredient: true });
    api.addStockItem.mockImplementation(async () => {
      api.getStockItems.mockResolvedValue({ data: { data: [...items, cabe] } });
      return { status: 201, data: { success: true, data: cabe } };
    });
    api.addSemiItem.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });
    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah Bahan Olahan" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nama" }), { target: { value: "Sambal" } });
    const search = async (term) => {
      const ingredient = screen.getByLabelText("Bahan 1");
      await waitFor(() => expect(optionNames(ingredient)).toContain("Susu Segar"));
      $(ingredient).select2("open");
      const field = document.querySelector(".select2-search__field");
      $(field).val(term).trigger("input");
    };

    // Not a Bahan Resep: no button, the bahan exists.
    await search("Air Galon");
    expect(await screen.findByText("Air Galon bukan Bahan Resep. Ubah di tab Bahan Baku → Edit.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buat Bahan Baku" })).not.toBeInTheDocument();

    await search("Cabe Rawit");
    expect(await screen.findByText('Bahan baku "Cabe Rawit" tidak ada.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Buat Bahan Baku" }));

    // Bahan Baku tab, Tambah Bahan with the name; always a Bahan Resep.
    expect(screen.queryByRole("form", { name: "Form bahan olahan" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Tambah Bahan" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Contoh: Cabe Rawit")).toHaveValue("Cabe Rawit");
    expect(screen.queryByRole("group", { name: "Bahan Resep" })).not.toBeInTheDocument();
    const category = screen.getByLabelText("Kategori");
    await waitFor(() => expect(optionNames(category)).toContain("Umum"));
    pick(category, "Umum", "Umum");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.addStockItem.mock.calls[0][0]).toMatchObject({ name: "Cabe Rawit", unit: "gr", isRecipeIngredient: true })
    );

    // Back to the bahan olahan form as it was, the new bahan picked.
    const dialog = await screen.findByRole("form", { name: "Form bahan olahan" });
    expect(within(dialog).getByRole("textbox", { name: "Nama" })).toHaveValue("Sambal");
    await waitFor(() => expect(within(dialog).getByLabelText("Bahan 1")).toHaveValue("99"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.addSemiItem.mock.calls[0][0]).toMatchObject({ name: "Sambal", components: [{ stockItemId: 99 }] })
    );
  });

  it("goes back to the bahan olahan form when Tambah Bahan is cancelled", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });
    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah Bahan Olahan" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Nama" }), { target: { value: "Sambal" } });
    const ingredient = screen.getByLabelText("Bahan 1");
    await waitFor(() => expect(optionNames(ingredient)).toContain("Susu Segar"));
    $(ingredient).select2("open");
    $(document.querySelector(".select2-search__field")).val("Kemiri").trigger("input");
    fireEvent.click(await screen.findByRole("button", { name: "Buat Bahan Baku" }));

    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    const dialog = await screen.findByRole("form", { name: "Form bahan olahan" });
    expect(within(dialog).getByRole("textbox", { name: "Nama" })).toHaveValue("Sambal");
    expect(api.addStockItem).not.toHaveBeenCalled();
  });

  it("adds a bahan olahan from bahan baku only", async () => {
    api.addSemiItem.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah Bahan Olahan" }));
    const dialog = screen.getByRole("form", { name: "Form bahan olahan" });
    const ingredient = within(dialog).getByLabelText("Bahan 1");
    await waitFor(() => expect(optionNames(ingredient)).toContain("Susu Segar"));
    expect(optionNames(ingredient)).not.toContain("Nasi");

    fireEvent.change(within(dialog).getByRole("textbox", { name: "Nama" }), { target: { value: "Sambal" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Pilih minimal satu bahan baku.")).toBeInTheDocument();
    expect(api.addSemiItem).not.toHaveBeenCalled();

    // Only the bahan baku: takaran, harga and porsi are filled at Catat Masak.
    pick(ingredient, "1", "Susu Segar");
    expect(within(dialog).queryByRole("textbox", { name: /Jumlah|Takaran/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByPlaceholderText("Contoh: 150")).not.toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("Harga Bahan");
    expect(dialog).not.toHaveTextContent("Porsi");
    expect(dialog).not.toHaveTextContent("Satuan Stok");
    expect(dialog).not.toHaveTextContent("Stok sekarang");
    // A bahan already in the list is not offered again; an empty line is ignored.
    fireEvent.click(within(dialog).getByRole("button", { name: "+ Tambah Bahan Baku" }));
    const secondIngredient = within(dialog).getByLabelText("Bahan 2");
    await waitFor(() => expect(optionNames(secondIngredient)).toContain("Bahan 03"));
    expect(optionNames(secondIngredient)).not.toContain("Susu Segar");

    // Sambal keeps for days: no daily write-off.
    expect(within(dialog).getByRole("radio", { name: /Dibuang tiap hari/ })).toBeChecked();
    fireEvent.click(within(dialog).getByRole("radio", { name: /Disimpan untuk besok/ }));
    expect(dialog).not.toHaveTextContent("Minimum Stok");
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(api.addSemiItem.mock.calls[0][0]).toEqual({
        name: "Sambal",
        minimumStock: 0,
        resetDaily: false,
        components: [{ stockItemId: 1 }],
      })
    );
    expect(await screen.findByText("Bahan olahan ditambahkan.")).toBeInTheDocument();
  });

  it("takes the bahan baku a Catat Masak is short of to Belanja", async () => {
    const onRestock = vi.fn();
    renderWithProviders(<StockManagement onRestock={onRestock} />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(within(rowOf("Nasi")).getByRole("button", { name: "Catat Masak" }));
    const dialog = screen.getByRole("form", { name: "Form catat masak" });
    const bahan = within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" });

    // Enough stock: no button.
    expect(within(dialog).queryByRole("button", { name: "Belanja Bahan Kurang" })).not.toBeInTheDocument();
    fireEvent.change(bahan, { target: { value: "20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Belanja Bahan Kurang" }));
    expect(onRestock).toHaveBeenCalledWith([{ stockItemId: 3, unit: "pcs" }]);
  });

  it("lets cashiers record a cooking with the portions counted", async () => {
    api.recordSemiProduction.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    expect(screen.queryByRole("button", { name: "Tambah Bahan Olahan" })).not.toBeInTheDocument();
    expect(within(rowOf("Nasi")).queryByRole("button", { name: "Ubah" })).not.toBeInTheDocument();
    fireEvent.click(within(rowOf("Nasi")).getByRole("button", { name: "Catat Masak" }));

    const dialog = screen.getByRole("form", { name: "Form catat masak" });
    // The jumlah of each bahan starts from the latest cooking's. Only
    // portions are counted: no Takaran 1 Porsi.
    const bahan = within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" });
    expect(bahan).toHaveValue("1");
    expect(dialog).not.toHaveTextContent("Takaran 1 Porsi");
    expect(dialog).not.toHaveTextContent("Berapa Kali Masak");

    fireEvent.change(bahan, { target: { value: "" } });
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" }), { target: { value: "20" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Isi jumlah bahan baku yang dipakai.")).toBeInTheDocument();

    fireEvent.change(bahan, { target: { value: "20" } });
    expect(dialog).toHaveTextContent("Stok sekarang: 10 pcs (stok kurang)");
    // Short of stock still saves: the bahan goes below 0 until it is bought.
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    expect(dialog).toHaveTextContent("Stok Bahan 03 jadi minus sampai dibelanjakan.");
    expect(within(dialog).getByRole("button", { name: "Ya, Simpan" })).toBeEnabled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Kembali" }));

    // Portions are counted, never weighed.
    expect(within(dialog).queryByRole("button", { name: "Timbang Hasil" })).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Berat Matang/)).not.toBeInTheDocument();

    // 5 pcs (Rp 5.000) for 20 portions.
    fireEvent.change(bahan, { target: { value: "5" } });
    expect(dialog).toHaveTextContent("Stok sekarang: 10 pcs");
    expect(dialog).not.toHaveTextContent("stok kurang");
    expect(dialog).toHaveTextContent("20 porsi");
    expect(dialog).toHaveTextContent("Rp 5.000");
    expect(dialog).toHaveTextContent("Rp 250");
    expect(dialog).toHaveTextContent("COGS per porsi");

    // Saving takes bahan baku out of stock, so it asks once more.
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    expect(dialog).toHaveTextContent("Stok bahan baku berkurang: Bahan 03 5 pcs. Stok Nasi bertambah 20 porsi.");
    expect(api.recordSemiProduction).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Kembali" }));
    expect(within(dialog).queryByRole("button", { name: "Ya, Simpan" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    // Editing a field asks again.
    fireEvent.change(within(dialog).getByPlaceholderText("Opsional"), { target: { value: "x" } });
    expect(within(dialog).queryByRole("button", { name: "Ya, Simpan" })).not.toBeInTheDocument();
    fireEvent.change(within(dialog).getByPlaceholderText("Opsional"), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Ya, Simpan" }));

    await waitFor(() =>
      expect(api.recordSemiProduction.mock.calls[0][0]).toEqual({
        semiItemId: 20,
        items: [{ stockItemId: 3, quantity: 5 }],
        portionQuantity: 20,
        note: "",
        // The Daily Prep's business day: today unless picked.
        producedDate: getJakartaDateKey(),
      })
    );
    expect(await screen.findByText("Catatan masak disimpan.")).toBeInTheDocument();
  });

  it("starts Catat Masak from the blueprint resep and rescales the bahan to the portions", async () => {
    api.getSemiItems.mockResolvedValue({
      data: { data: [{ ...nasi, defaultPortions: 80, standardUnitCost: 13 }] },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    // The list shows the HPP standar.
    expect(await within(rowOf("Nasi")).findByText("Standar Rp 13 / porsi")).toBeInTheDocument();
    fireEvent.click(within(rowOf("Nasi")).getByRole("button", { name: "Catat Masak" }));

    // Stock left: one standard batch, a standard cooking is just Simpan.
    const dialog = screen.getByRole("form", { name: "Form catat masak" });
    expect(within(dialog).getByRole("button", { name: "Catat Masak" })).toHaveAttribute("aria-pressed", "true");
    const bahan = within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" });
    const portions = within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" });
    expect([bahan.value, portions.value]).toEqual(["1", "80"]);
    expect(dialog).toHaveTextContent("Stok sekarang: 78 porsi");
    expect(dialog).not.toHaveTextContent("Belum ada blueprint resep.");
    expect(within(dialog).queryByRole("button", { name: "Simpan Takaran Standar" })).not.toBeInTheDocument();

    // The bahan follow the portions, and stay editable.
    fireEvent.change(portions, { target: { value: "160" } });
    expect(bahan).toHaveValue("2");
    fireEvent.change(portions, { target: { value: "" } });
    expect(bahan).toHaveValue("2");
    fireEvent.change(portions, { target: { value: "20" } });
    expect(bahan).toHaveValue("0,25");
    fireEvent.change(bahan, { target: { value: "0,3" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    expect(dialog).toHaveTextContent("Stok bahan baku berkurang: Bahan 03 0,3 pcs. Stok Nasi bertambah 20 porsi.");
  });

  it("saves the blueprint resep in its own menu, then Catat Masak cooks what was sold short from it", async () => {
    api.saveSemiStandard.mockResolvedValue({ data: { success: true, message: "Takaran standar Nasi disimpan." } });
    api.recordSemiProduction.mockResolvedValue({ data: { success: true } });
    // 10 porsi sold before anything was cooked, and no blueprint yet.
    api.getSemiItems.mockResolvedValue({
      data: {
        data: [
          {
            ...nasi,
            stock: -10,
            stockValue: 0,
            defaultPortions: null,
            components: [{ ...nasi.components[0], quantity: 0 }],
          },
        ],
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(within(await findRow("Nasi")).getByRole("button", { name: "Catat Masak" }));

    // By hand until there is a blueprint: the portions sold short, no bahan.
    const dialog = screen.getByRole("form", { name: "Form catat masak" });
    expect(dialog).toHaveTextContent("Stok sekarang: -10 porsi");
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" })).toHaveValue("10");
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" })).toHaveValue("");
    expect(dialog).toHaveTextContent("Belum ada blueprint resep.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Isi Blueprint Resep" }));

    // Blueprint Resep: 1 pcs makes 12 porsi, saved without cooking.
    expect(within(dialog).getByRole("button", { name: "Blueprint Resep" })).toHaveAttribute("aria-pressed", "true");
    expect(within(dialog).queryByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" })).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan Blueprint" }));
    expect(await screen.findByText("Isi takaran bahan baku.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Takaran Bahan 03" }), { target: { value: "1" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan Blueprint" }));
    expect(await screen.findByText("Isi hasil porsi.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByPlaceholderText("Contoh: 12"), { target: { value: "12" } });
    // 1 pcs at Rp 1.000 for 12 porsi.
    expect(dialog).toHaveTextContent("COGS standar per porsiRp 83");
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan Blueprint" }));
    await waitFor(() =>
      expect(api.saveSemiStandard.mock.calls[0][0]).toEqual({
        semiItemId: 20,
        items: [{ stockItemId: 3, quantity: 1 }],
        portionQuantity: 12,
      })
    );
    expect(await screen.findByText("Takaran standar Nasi disimpan.")).toBeInTheDocument();
    expect(api.recordSemiProduction).not.toHaveBeenCalled();

    // Back to Catat Masak, the bahan for the 10 porsi short: 1 / 12 x 10.
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Catat Masak" })).toHaveAttribute("aria-pressed", "true")
    );
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" })).toHaveValue("10");
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" })).toHaveValue("0,833");
    expect(dialog).not.toHaveTextContent("Belum ada blueprint resep.");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" }), { target: { value: "24" } });
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" })).toHaveValue("2");
    fireEvent.change(within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" }), { target: { value: "10" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Ya, Simpan" }));

    await waitFor(() =>
      expect(api.recordSemiProduction.mock.calls[0][0]).toMatchObject({
        semiItemId: 20,
        items: [{ stockItemId: 3, quantity: 0.833 }],
        portionQuantity: 10,
      })
    );
  });

  it("opens the blueprint resep with the one saved", async () => {
    api.getSemiItems.mockResolvedValue({
      data: { data: [{ ...nasi, stock: -10, defaultPortions: 12 }] },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(within(await findRow("Nasi")).getByRole("button", { name: "Catat Masak" }));
    const dialog = screen.getByRole("form", { name: "Form catat masak" });
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Bahan 03" })).toHaveValue("0,833");

    fireEvent.click(within(dialog).getByRole("button", { name: "Blueprint Resep" }));
    expect(within(dialog).getByRole("textbox", { name: "Takaran Bahan 03" })).toHaveValue("1");
    expect(within(dialog).getByPlaceholderText("Contoh: 12")).toHaveValue("12");
    // Switching back keeps what Catat Masak had.
    fireEvent.click(within(dialog).getByRole("button", { name: "Catat Masak" }));
    expect(within(dialog).getByRole("textbox", { name: "Jumlah Porsi Jadi (porsi)" })).toHaveValue("10");
  });

  it("shows the cooking history and lets admins undo only the latest", async () => {
    api.getSemiProductions.mockResolvedValue({
      data: {
        data: [
          { id: 8, batchQuantity: 1, outputWeight: null, portionQuantity: 15, cost: 1000, unitCost: 67, producedAt: "2026-10-28 14:00:00", userName: "Admin", note: "dibagi langsung", items: [{ stockItemId: 3, name: "Bahan 03", quantity: 1, unit: "pcs" }] },
          { id: 7, batchQuantity: 5, outputWeight: 12000, portionQuantity: 80, cost: 70000, unitCost: 875, producedAt: "2026-10-28 08:00:00", userName: "Admin", note: "", items: [{ stockItemId: 3, name: "Bahan 03", quantity: 5, unit: "pcs" }] },
        ],
      },
    });
    api.deleteSemiProduction.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(within(rowOf("Nasi")).getByRole("button", { name: "Riwayat" }));

    const dialog = await screen.findByRole("dialog", { name: "Riwayat masak Nasi" });
    expect(await within(dialog).findByText("dibagi langsung")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("80 porsi");
    expect(dialog).not.toHaveTextContent("x masak");
    expect(dialog).toHaveTextContent("ditimbang 12.000 gr");
    expect(within(dialog).getAllByRole("button", { name: "Batalkan" })).toHaveLength(1);

    fireEvent.click(within(dialog).getByRole("button", { name: "Batalkan" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Ya, batalkan" }));
    await waitFor(() => expect(api.deleteSemiProduction.mock.calls[0][0]).toBe(8));
  });

  it("lets cashiers throw portions away with a bukti foto and shows the kerugian", async () => {
    api.recordSemiWaste.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(within(rowOf("Nasi")).getByRole("button", { name: "Penyesuaian Stok" }));

    const dialog = screen.getByRole("form", { name: "Form penyesuaian stok" });
    const quantity = within(dialog).getByPlaceholderText("Contoh: 5");
    fireEvent.change(quantity, { target: { value: "80" } });
    expect(dialog).toHaveTextContent("Lebih dari sisa stok (78 porsi)");
    expect(within(dialog).getByRole("button", { name: "Simpan" })).toBeDisabled();

    // 5 of 78 portions worth Rp 68.250: Rp 4.375.
    fireEvent.change(quantity, { target: { value: "5" } });
    expect(dialog).toHaveTextContent("Rp 4.375");
    const reason = within(dialog).getByRole("combobox", { name: "Alasan" });
    expect(Array.from(reason.options, (option) => option.value)).toEqual(["Basi", "Jatuh", "Gosong", "Expired", "Lainnya"]);
    fireEvent.change(reason, { target: { value: "Jatuh" } });
    // Kasir must add a photo of what is thrown away.
    expect(dialog).toHaveTextContent("Foto bukti (wajib)");
    expect(within(dialog).getByRole("button", { name: "Simpan" })).toBeDisabled();
    const camera = within(dialog).getByLabelText("Ambil foto bukti buang");
    expect(camera).toHaveAttribute("capture", "environment");
    fireEvent.change(camera, { target: { files: [photo("nasi-jatuh.jpg")] } });
    expect(await within(dialog).findByAltText("Bukti buang 1")).toHaveAttribute("src", "blob:nasi-jatuh.jpg");
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(api.recordSemiWaste.mock.calls[0][0]).toEqual({
        semiItemId: 20,
        quantity: 5,
        reason: "Jatuh",
        note: "",
        files: [expect.objectContaining({ name: "nasi-jatuh.jpg" })],
      })
    );
    expect(await screen.findByText("Kerugian dicatat.")).toBeInTheDocument();
  });

  it("lets admins throw bahan baku away, the photo optional", async () => {
    api.recordStockWaste.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    fireEvent.click(rowAction(await findRow("Susu Segar"), "Penyesuaian Stok"));
    const dialog = screen.getByRole("form", { name: "Form penyesuaian stok" });
    expect(dialog).toHaveTextContent("Penyesuaian Stok Susu Segar");
    expect(dialog).toHaveTextContent("Sisa stok: 800 ml");
    expect(dialog).toHaveTextContent("Jumlah dibuang (ml)");
    expect(dialog).toHaveTextContent("Foto bukti (opsional)");

    // 100 of 800 ml worth Rp 20.488: Rp 2.561.
    fireEvent.change(within(dialog).getByPlaceholderText("Contoh: 5"), { target: { value: "100" } });
    expect(dialog).toHaveTextContent("Rp 2.561");
    fireEvent.change(within(dialog).getByRole("combobox", { name: "Alasan" }), { target: { value: "Expired" } });
    fireEvent.change(within(dialog).getByPlaceholderText("Opsional"), { target: { value: "lewat tanggal" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(api.recordStockWaste.mock.calls[0][0]).toEqual({
        stockItemId: 1,
        quantity: 100,
        reason: "Expired",
        note: "lewat tanggal",
        files: [],
      })
    );
    expect(await screen.findByText("Kerugian dicatat.")).toBeInTheDocument();
    expect(screen.queryByRole("form", { name: "Form penyesuaian stok" })).not.toBeInTheDocument();
  });

  it("tells COGS Sekarang (average of the stock) from the last cooking's cost", async () => {
    // Portions of an older, dearer cooking are still in stock.
    api.getSemiItems.mockResolvedValue({
      data: {
        data: [{ ...nasi, stock: 20, stockValue: 73183, averageCost: 3659, lastProduction: { ...nasi.lastProduction, unitCost: 3193 } }],
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    const row = rowOf("Nasi");
    expect(row).toHaveTextContent("COGS Rp 3.193 / porsi");
    expect(row).toHaveTextContent("Rp 3.659 / porsiRata-rata stok, ada sisa masak sebelumnya");
  });

  it("lists the kerugian of bahan olahan per day and lets admins undo the latest write-off of an item", async () => {
    api.getStockWastes.mockResolvedValue({
      data: {
        data: {
          wastes: [
            semiWaste(12, { quantity: 70, cost: 61250, reason: "Sisa akhir hari", createdAt: "2026-10-28 22:00:00" }),
            semiWaste(11, { quantity: 8, cost: 7000, reason: "Penyesuaian", createdAt: "2026-10-28 15:00:00" }),
          ],
          dailyTotals: [{ date: "2026-10-28", cost: 68250, entries: 2 }],
        },
      },
    });
    api.deleteSemiWaste.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    // A button inside the tab that shows a table on the page in place of the
    // list, not a dialog.
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    expect(screen.queryByRole("region", { name: "Riwayat kerugian" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Tambah Bahan Olahan")).not.toBeInTheDocument();

    const history = await screen.findByRole("region", { name: "Riwayat kerugian" });
    expect(await within(history).findByText("Sisa akhir hari")).toBeInTheDocument();
    // Only this tab's kind.
    expect(api.getStockWastes).toHaveBeenCalledWith({ kind: "semi" });
    expect(history).toHaveTextContent("Porsi bahan olahan yang dibuang");
    // A table: one row per write-off under its day, with the day's total.
    const table = within(history).getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Bahan",
      "Jumlah",
      "Alasan",
      "Dicatat",
      "Bukti",
      "Kerugian",
      "Aksi",
    ]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))).toEqual([
      [expect.stringContaining("28 Okt 2026"), "Rp 68.250", ""],
      ["Nasi", "70 porsi", "Sisa akhir hari", expect.stringContaining("Admin"), "-", "Rp 61.250", "Batalkan"],
      ["Nasi", "8 porsi", "Penyesuaian", expect.stringContaining("Admin"), "-", "Rp 7.000", ""],
    ]);
    expect(within(history).getAllByRole("button", { name: "Batalkan" })).toHaveLength(1);

    fireEvent.click(within(history).getByRole("button", { name: "Batalkan" }));
    fireEvent.click(within(history).getByRole("button", { name: "Ya, kembalikan ke stok" }));
    await waitFor(() => expect(api.deleteSemiWaste.mock.calls[0][0]).toBe(12));

    // Kembali shows the Bahan Olahan list again.
    fireEvent.click(within(history).getByRole("button", { name: "Kembali" }));
    expect(screen.queryByRole("region", { name: "Riwayat kerugian" })).not.toBeInTheDocument();
    expect(rowOf("Nasi")).toHaveTextContent("Catat Masak");
  });

  it("has its own Riwayat Kerugian for bahan baku, with the bukti foto", async () => {
    api.getStockWastes.mockResolvedValue({
      data: {
        data: {
          wastes: [
            {
              id: 5, kind: "raw", itemId: 1, stockItemId: 1, itemName: "Susu Segar", wasteDate: "2026-10-28", quantity: 250, unit: "ml",
              cost: 6403, reason: "Basi", note: "kulkas mati", userName: "Kasir", createdAt: "2026-10-28 16:00:00",
              photos: [{ id: 4, url: "/api/stock-item/waste-photos/raw/4" }],
            },
          ],
          dailyTotals: [{ date: "2026-10-28", cost: 6403, entries: 1 }],
        },
      },
    });
    api.deleteStockWaste.mockResolvedValue({ data: { success: true } });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));
    const history = await screen.findByRole("region", { name: "Riwayat kerugian" });
    expect(await within(history).findByText("kulkas mati")).toBeInTheDocument();
    expect(api.getStockWastes).toHaveBeenCalledWith({ kind: "raw" });
    expect(history).toHaveTextContent("Bahan baku yang dibuang");
    // In place of the bahan baku list.
    expect(screen.queryByPlaceholderText("Search stock")).not.toBeInTheDocument();

    const row = within(history).getAllByRole("row")[2];
    expect(within(row).getAllByRole("cell").map((cell) => cell.textContent)).toEqual([
      "Susu Segarkulkas mati", "250 ml", "Basi", expect.stringContaining("Kasir"), "", "Rp 6.403", "Batalkan",
    ]);
    // The bukti foto opens in full size.
    const photo = within(row).getByAltText("Bukti buang Susu Segar 1");
    expect(photo.getAttribute("src")).toMatch(/\/api\/stock-item\/waste-photos\/raw\/4$/);
    expect(photo.closest("a")).toHaveAttribute("target", "_blank");

    fireEvent.click(within(row).getByRole("button", { name: "Batalkan" }));
    fireEvent.click(within(history).getByRole("button", { name: "Ya, kembalikan ke stok" }));
    await waitFor(() => expect(api.deleteStockWaste.mock.calls[0][0]).toBe(5));
    expect(api.deleteSemiWaste).not.toHaveBeenCalled();

    fireEvent.click(within(history).getByRole("button", { name: "Kembali" }));
    expect(rowOf("Susu Segar")).toBeInTheDocument();
  });

  it("totals the kerugian of today, this week (from Monday) and this month", async () => {
    // Friday 30 Oct 2026: the week started on Monday the 26th.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-30T10:00:00+07:00"));
    api.getStockWastes.mockResolvedValue({
      data: {
        data: {
          wastes: [
            semiWaste(15, { wasteDate: "2026-10-30", quantity: 2, cost: 6180, reason: "Jatuh", createdAt: "2026-10-30 16:50:00" }),
          ],
          dailyTotals: [
            { date: "2026-10-30", cost: 6180, entries: 1 },
            { date: "2026-10-28", cost: 68250, entries: 2 },
            { date: "2026-10-25", cost: 5000, entries: 1 },
            { date: "2026-09-30", cost: 1000, entries: 1 },
          ],
        },
      },
    });

    try {
      renderWithProviders(<StockManagement />, { preloadedState: asCashier });
      await findRow("Susu Segar");
      fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
      fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));

      const totals = await screen.findByRole("list", { name: "Total kerugian" });
      expect(within(totals).getAllByRole("listitem").map((card) => card.textContent)).toEqual([
        "Hari iniRp 6.180",
        "Minggu iniRp 74.430",
        "Bulan iniRp 79.430",
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("closes Riwayat Kerugian when another tab is chosen", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));
    await screen.findByRole("region", { name: "Riwayat kerugian" });

    fireEvent.click(screen.getByRole("button", { name: "Bahan Baku" }));
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    expect(screen.queryByRole("region", { name: "Riwayat kerugian" })).not.toBeInTheDocument();
    expect(rowOf("Nasi")).toBeInTheDocument();
  });

  it("shows a recount above the stock as a selisih lebih that lowers the day's kerugian", async () => {
    api.getStockWastes.mockResolvedValue({
      data: {
        data: {
          wastes: [
            semiWaste(14, { wasteDate: "2026-10-30", quantity: -50, cost: -43750, reason: "Penyesuaian", createdAt: "2026-10-30 16:00:00" }),
            semiWaste(13, { wasteDate: "2026-10-30", quantity: 50, cost: 43750, reason: "Penyesuaian", createdAt: "2026-10-30 15:59:00" }),
          ],
          dailyTotals: [{ date: "2026-10-30", cost: 0, entries: 2 }],
        },
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asAdmin });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));

    const history = await screen.findByRole("region", { name: "Riwayat kerugian" });
    expect(await within(history).findByText("lebih 50 porsi")).toBeInTheDocument();
    expect(within(history).getByText("-Rp 43.750")).toHaveClass("text-green-400");
    expect(within(history).getByText("50 porsi")).toBeInTheDocument();
  });

  it("says when no portion was thrown away", async () => {
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));
    const empty = await screen.findByRole("region", { name: "Riwayat kerugian" });
    expect(await within(empty).findByText("Belum ada porsi yang dibuang.")).toBeInTheDocument();
    expect(within(empty).queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
  });

  it("shows the next 10 write-offs on the next page", async () => {
    api.getStockWastes.mockResolvedValue({
      data: {
        data: {
          wastes: Array.from({ length: 12 }, (_, index) =>
            semiWaste(100 - index, { quantity: index + 1, cost: 1000, reason: "Basi", userName: "Kasir" })
          ),
          dailyTotals: [{ date: "2026-10-28", cost: 12000, entries: 12 }],
        },
      },
    });
    renderWithProviders(<StockManagement />, { preloadedState: asCashier });

    await findRow("Susu Segar");
    fireEvent.click(screen.getByRole("button", { name: "Bahan Olahan" }));
    fireEvent.click(screen.getByRole("button", { name: "Riwayat Kerugian" }));
    const history = await screen.findByRole("region", { name: "Riwayat kerugian" });
    expect(await within(history).findByText("10 porsi")).toBeInTheDocument();
    expect(history).toHaveTextContent("Showing 1 - 10 of 12");
    expect(within(history).queryByText("11 porsi")).not.toBeInTheDocument();
    // Kasir see the kerugian but cannot undo it.
    expect(within(history).queryByRole("button", { name: "Batalkan" })).not.toBeInTheDocument();

    fireEvent.click(within(history).getByRole("button", { name: "Next" }));
    expect(history).toHaveTextContent("Showing 11 - 12 of 12");
    expect(within(history).getByText("12 porsi")).toBeInTheDocument();
    // The day's total stays the whole day's on every page.
    expect(history).toHaveTextContent("Rp 12.000");
  });
});
