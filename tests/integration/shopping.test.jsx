import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import $ from "jquery";
import { SnackbarProvider } from "notistack";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx-js-style";
import * as api from "../../src/https/index";
import ShoppingManagement from "../../src/features/inventory/components/ShoppingManagement";
import ReceiptPicker from "../../src/features/inventory/components/shopping/ReceiptPicker";
import useMerkOptions from "../../src/features/inventory/hooks/useMerkOptions";
import usePurchaseForm from "../../src/features/inventory/hooks/usePurchaseForm";
import { periodRange, rangeLabel } from "../../src/features/inventory/utils/periods";
import { historyTabOf } from "../../src/features/inventory/utils/purchaseKinds";
import * as receiptImages from "../../src/features/inventory/utils/receiptImages";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  deletePostedNota: vi.fn(),
  deletePurchaseAttachment: vi.fn(),
  deletePurchaseDraft: vi.fn(),
  deletePurchaseItem: vi.fn(),
  getBelanjaNotas: vi.fn(),
  getMerks: vi.fn(() => Promise.resolve({ data: { data: [] } })),
  getPaymentSources: vi.fn(),
  getPurchaseDrafts: vi.fn(),
  getPurchaseNotas: vi.fn(),
  getPurchases: vi.fn(),
  getShoppingActivityLogs: vi.fn(),
  getShoppingSummary: vi.fn(),
  getShoppingSuppliers: vi.fn(),
  getSupplyPurchaseDrafts: vi.fn(),
  getSupplyPurchaseNotas: vi.fn(),
  getSupplyPurchases: vi.fn(),
  savePurchase: vi.fn(),
  saveSupplyPurchase: vi.fn(),
  updatePostedNota: vi.fn(),
  updatePurchaseDraft: vi.fn(),
  updatePurchaseItem: vi.fn(),
  uploadPurchaseAttachments: vi.fn(),
  uploadSupplyPurchaseAttachments: vi.fn(),
}));
// The Excel export is read back from the workbook instead of written to disk.
// xlsx-js-style is CommonJS: its functions sit on the default export.
vi.mock("xlsx-js-style", async (importOriginal) => {
  const actual = await importOriginal();
  const library = actual.default ?? actual;
  const writeFile = vi.fn();
  return { ...library, writeFile, default: { ...library, writeFile } };
});
// jsdom cannot decode images; the photos are sent as picked. It also has no
// camera, so each camera test says whether the device is a phone.
vi.mock("../../src/features/inventory/utils/receiptImages", async (importOriginal) => ({
  ...(await importOriginal()),
  compressReceiptImage: vi.fn(),
  supportsNativeCapture: vi.fn(),
}));

const history = (id, overrides = {}) => ({
  id,
  purchaseId: 7,
  itemName: "Gula",
  purchaseDate: "2026-09-15",
  supplierName: "Pasar Uji",
  paymentMethod: "Cash",
  quantity: 2000,
  unit: "gr",
  unitPrice: 15,
  total: 30000,
  stockQuantity: 2000,
  stockUnit: "gr",
  stockAverageCost: 15,
  stockValueAfter: 30000,
  attachments: [],
  ...overrides,
});
const receipts = [
  { id: 3, url: "/api/shopping/purchase-attachments/3", name: "nota.jpg" },
  { id: 4, url: "/api/shopping/purchase-attachments/4", name: "kuitansi.jpg" },
];
const sources = [
  { id: 1, name: "Kasir (Tunai)", balance: 85000, isActive: true },
  { id: 2, name: "Niskala", balance: 10000, isActive: true },
];
// The history opens on Bulan Ini.
const thisMonth = periodRange("month");
const photo = (name, type = "image/jpeg") => new File(["x"], name, { type });
// No draft nota and no posted nota (Per Nota) unless a test sets them.
beforeEach(() => {
  api.getPurchaseDrafts.mockResolvedValue({ data: { data: [] } });
  api.getSupplyPurchaseDrafts.mockResolvedValue({ data: { data: [] } });
  api.getPurchaseNotas.mockResolvedValue({ data: { data: { notas: [], total: 0, page: 1 } } });
  api.getSupplyPurchaseNotas.mockResolvedValue({ data: { data: { notas: [], total: 0, page: 1 } } });
  api.getBelanjaNotas.mockResolvedValue({ data: { data: { struks: [], total: 0, page: 1 } } });
  api.getShoppingSummary.mockResolvedValue({ data: { data: null } });
});
// A posted nota as listed by the Per Nota history.
const postedNota = (id, overrides = {}) => ({
  id,
  kind: "raw",
  date: "2026-09-15",
  suplierId: 1,
  supplierName: "Pasar Uji",
  paymentSourceId: 1,
  paymentMethod: "Kasir (Tunai)",
  note: "Belanja mingguan",
  subtotal: 100000,
  shippingCost: 10000,
  discountType: "percent",
  discountValue: 10,
  discountAmount: 10000,
  taxPercent: 11,
  taxAmount: 11000,
  total: 111000,
  createdBy: "Kasir Uji",
  createdAt: "2026-09-15 08:00:00",
  postedBy: "Admin Uji",
  postedAt: "2026-09-15 09:30:00",
  items: [
    { id: 71, stockItemId: 5, itemName: "Gula", quantity: 2000, unit: "gr", unitPrice: 15, total: 30000, costTotal: 33300, stockQuantity: 2000, stockUnit: "gr", stockAverageCost: 15, stockValueAfter: 36250 },
    { id: 72, stockItemId: 6, itemName: "Kopi", quantity: 1, unit: "kg", unitPrice: 50000, total: 50000, costTotal: 55500, stockQuantity: 1000, stockUnit: "gr", stockAverageCost: 56, stockValueAfter: 56000 },
    { id: 73, stockItemId: 7, itemName: "Teh", quantity: 500, unit: "gr", unitPrice: 30, total: 15000, costTotal: 16650, stockQuantity: 500, stockUnit: "gr", stockAverageCost: 33, stockValueAfter: 16500 },
    { id: 74, stockItemId: 8, itemName: "Susu", quantity: 1, unit: "liter", unitPrice: 5000, total: 5000, costTotal: 5550, stockQuantity: 1000, stockUnit: "ml", stockAverageCost: 6, stockValueAfter: 6000 },
  ],
  attachments: [],
  ...overrides,
});
// notistack's enqueueSnackbar works once a SnackbarProvider exists, as in the app.
const hookWrapper = ({ children }) => (
  <SnackbarProvider>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      {children}
    </QueryClientProvider>
  </SnackbarProvider>
);

const itemGroups = [
  {
    stockItemId: 5,
    itemName: "Gula",
    stock: 2500,
    stockUnit: "gr",
    averageCost: 14.5,
    stockValue: 36250,
    purchaseCount: 2,
    histories: [history(91, { attachments: receipts }), history(90, { purchaseId: 6, purchaseDate: "2026-09-01", quantity: 500, total: 7500, stockQuantity: 500 })],
    logs: [
      { id: 1, action: "create", userName: "Admin Uji", createdAt: "2026-09-15T03:00:00Z", newData: { quantity: 2000, unit: "gr", unitPrice: 15 } },
      { id: 2, action: "edit", userName: "Admin Uji", createdAt: "2026-09-16T03:00:00Z", oldData: { quantity: 400, unit: "gr", unitPrice: 20 }, newData: { quantity: 500, unit: "gr", unitPrice: 15 } },
    ],
  },
];
const stockItems = [{ id: 5, name: "Gula", unit: "gr" }];
// The <optgroup>s of a select2: [label, option texts].
const groupsOf = (select) =>
  Array.from(select.querySelectorAll("optgroup"), (group) => [group.label, Array.from(group.children, (option) => option.text)]);

// Opens a tab of the history (Riwayat jenis belanja) by its label.
const showTab = (label) =>
  fireEvent.click(within(screen.getByRole("group", { name: "Riwayat jenis belanja" })).getByRole("button", { name: label }));
// The history opens on Semua; these tests look at the Bahan Baku tab unless
// they say otherwise (tab: null stays on Semua).
const renderShopping = (isAdmin = true, { tab = "Bahan Baku" } = {}) => {
  const view = renderWithProviders(<ShoppingManagement stockItems={stockItems} isAdmin={isAdmin} />);
  if (tab) showTab(tab);
  return view;
};
// Opens the detail of Gula (stok, COGS, riwayat, log): nota #7, then the
// Riwayat of its Gula line in the Detail Struk.
const openGulaDetail = async (isAdmin = true) => {
  api.getPurchaseNotas.mockResolvedValue({ data: { data: { notas: [postedNota(7)], total: 1, page: 1 } } });
  const view = renderShopping(isAdmin);
  const nota = await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
  fireEvent.click(within(nota).getByText("Gula").closest("tr"));
  const struk = screen.getByRole("dialog", { name: "Detail Struk #7 Pasar Uji" });
  fireEvent.click(within(struk).getByRole("button", { name: "Riwayat Gula" }));
  await screen.findByRole("dialog", { name: "Gula" });
  return view;
};

describe("shopping history", () => {
  beforeEach(() => {
    api.getShoppingSuppliers.mockResolvedValue({ data: { data: [{ id: 1, name: "Pasar Uji" }] } });
    api.getPurchases.mockResolvedValue({ data: { data: { purchases: [], itemGroups, groupTotal: 12, totalSpending: 30227345.6, total: 2 } } });
    api.getPaymentSources.mockResolvedValue({ data: { data: sources } });
    receiptImages.compressReceiptImage.mockImplementation(async (file) => file);
    URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
    URL.revokeObjectURL = vi.fn();
  });

  it("shows the History of every line made, changed and deleted, 10 a page, by period, to admins only", async () => {
    const logOf = (index, action = "create") => ({
      id: `raw-${index}`,
      kind: index === 1 ? "Perlengkapan" : "Bahan Baku",
      itemName: `Barang ${index}`,
      supplierName: "Pasar",
      action,
      oldData: { quantity: 500, unit: "gr", unitPrice: 20 },
      newData: { quantity: 400, unit: "gr", unitPrice: 25 },
      userName: "Admin",
      createdAt: "2026-11-16T03:00:00Z",
    });
    // 12 logs: 10 on page 1, 2 on page 2; the server filters and pages.
    api.getShoppingActivityLogs.mockImplementation(async ({ page = 1, action } = {}) => {
      const all = Array.from({ length: 12 }, (_, index) => logOf(index + 1, index === 11 ? "delete" : index === 10 ? "edit" : "create"));
      const matching = action ? all.filter((log) => log.action === action) : all;
      return { data: { data: { logs: matching.slice((page - 1) * 10, page * 10), total: matching.length, page, pageSize: 10 } } };
    });
    const cashier = renderShopping(false);
    expect(screen.queryByRole("button", { name: "History" })).not.toBeInTheDocument();
    cashier.unmount();

    renderShopping(true);
    fireEvent.click(await screen.findByRole("button", { name: "History" }));
    const dialog = await screen.findByRole("dialog", { name: "History Belanja" });
    expect(await within(dialog).findByText("Barang 1")).toBeInTheDocument();
    expect(within(dialog).getByText("Perlengkapan")).toBeInTheDocument();
    expect(within(dialog).getByText("Barang 10")).toBeInTheDocument();
    expect(within(dialog).queryByText("Barang 11")).not.toBeInTheDocument();
    expect(within(dialog).getByText("Showing 1 - 10 of 12")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Prev" })).toBeDisabled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Next" }));
    expect(await within(dialog).findByText("Barang 11")).toBeInTheDocument();
    expect(within(dialog).getByText("Showing 11 - 12 of 12")).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Next" })).toBeDisabled();

    // No Tambah/Edit/Hapus filter: a period of days instead, sent to the
    // server from page 1.
    expect(within(dialog).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
    expect(within(dialog).getByText("Semua waktu")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("Periode"), { target: { value: "today" } });
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
    await waitFor(() =>
      expect(api.getShoppingActivityLogs).toHaveBeenLastCalledWith({ page: 1, from: today, to: today })
    );
    expect(await within(dialog).findByText("Showing 1 - 10 of 12")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("dialog", { name: "History Belanja" })).not.toBeInTheDocument();
  });

  it("lists Per Item: every purchase of an item summed, the date and COGS of the latest, and the TOTAL PENGELUARAN, paged and searchable", async () => {
    renderShopping();
    fireEvent.click(await screen.findByRole("button", { name: "Per Item" }));

    const row = (await screen.findByText("2 history")).closest("tr");
    expect(row).toHaveTextContent("Gula");
    // The latest purchase: 15 September, nota #7.
    expect(screen.getByRole("columnheader", { name: "Terakhir Dibeli" })).toBeInTheDocument();
    expect(row.cells[1]).toHaveTextContent("#7 - Cash · 2 bukti");
    // Both purchases: 2.000 gr + 500 gr, Rp 30.000 + Rp 7.500.
    expect(row.cells[4]).toHaveTextContent(/^2\.500 gr$/);
    expect(row.cells[5]).toHaveTextContent(/^2\.500 gr$/);
    expect(row).toHaveTextContent("Rp 15 / gr");
    expect(screen.getByRole("columnheader", { name: "COGS Setelah" })).toBeInTheDocument();
    // What every purchase of the 12 items cost (all pages) closes the table, under Jumlah.
    const footer = screen.getByText("TOTAL PENGELUARAN").closest("tr");
    expect(Array.from(footer.cells, (cell) => cell.textContent)).toEqual([
      `TOTAL PENGELUARAN12 item · Bulan Ini (${rangeLabel(thisMonth)})`,
      "Rp 30.227.346",
    ]);
    expect(footer.cells[0].colSpan).toBe(7);
    // Jumlah is the last column.
    const headers = screen.getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(headers.at(-1)).toBe("Jumlah");
    expect(headers).not.toContain("Harga Satuan");
    expect(row.cells[7]).toHaveTextContent(/^Rp 37\.500$/);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(api.getPurchases).toHaveBeenLastCalledWith({ search: "", page: 1, ...thisMonth });

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    await waitFor(() => expect(api.getPurchases).toHaveBeenLastCalledWith({ search: "", page: 2, ...thisMonth }));
    fireEvent.change(screen.getByLabelText("Cari riwayat belanja"), { target: { value: "gul" } });
    await waitFor(() => expect(api.getPurchases).toHaveBeenLastCalledWith({ search: "gul", page: 1, ...thisMonth }));

    // A row opens the same detail as a line of a struk.
    fireEvent.click(screen.getByText("2 history").closest("tr"));
    expect(within(screen.getByRole("dialog")).getByText("2 history pembelian")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("COGS Sekarang");
    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));

    // Back to Per Struk.
    fireEvent.click(screen.getByRole("button", { name: "Per Struk" }));
    expect(await screen.findByText("Belum ada belanja bahan baku tersimpan.")).toBeInTheDocument();
    expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "gul", page: 1, ...thisMonth });
  });

  it("keeps each kemasan of a bahan on its own row: Beras by weight, per karung and per kantong", async () => {
    const beras = (id, overrides) =>
      history(id, { purchaseId: id, itemName: "Beras", stockUnit: "kg", stockAverageCost: 13180, ...overrides });
    api.getPurchases.mockResolvedValue({
      data: {
        data: {
          purchases: [],
          itemGroups: [
            {
              ...itemGroups[0],
              stockItemId: 4,
              itemName: "Beras",
              stockUnit: "kg",
              purchaseCount: 5,
              histories: [
                beras(95, { purchaseDate: "2026-10-30", supplierName: "Toko A", quantity: 1, unit: "karung", packSize: 5, stockQuantity: 5, total: 70000 }),
                beras(94, { purchaseDate: "2026-10-22", supplierName: "Toko C", merkId: 1, merkName: "Rojolele", quantity: 10, unit: "kg", stockQuantity: 10, total: 140000 }),
                beras(93, { purchaseDate: "2026-10-10", supplierName: "Toko B", quantity: 30000, unit: "gr", stockQuantity: 30, total: 420000 }),
                beras(92, { purchaseDate: "2026-10-05", supplierName: "Toko A", quantity: 2, unit: "karung", packSize: 5, stockQuantity: 10, total: 140000 }),
                beras(91, { purchaseDate: "2026-10-01", supplierName: "Toko A", quantity: 1, unit: "kantong", packSize: 3, stockQuantity: 3, total: 45000 }),
              ],
            },
          ],
          groupTotal: 1,
          totalSpending: 815000,
          total: 5,
        },
      },
    });
    renderShopping();
    fireEvent.click(await screen.findByRole("button", { name: "Per Item" }));

    await screen.findByText("Toko C, Toko B");
    const rows = screen.getAllByRole("button").filter((element) => element.tagName === "TR");
    expect(rows.map((row) => [row.cells[0].textContent, row.cells[4].textContent, row.cells[5].textContent, row.cells[7].textContent])).toEqual([
      ["Beras· karung isi 5 kg2 history", "3 karung (isi 5 kg)", "15 kg", "Rp 210.000"],
      // kg and gr of Beras by weight add up in its stock unit.
      ["Beras2 history", "40 kg", "40 kg", "Rp 560.000"],
      ["Beras· kantong isi 3 kg1 history", "1 kantong (isi 3 kg)", "3 kg", "Rp 45.000"],
    ]);
    const [karung, kiloan] = rows;
    // The latest purchase of each row, and each toko and merk once, latest first.
    expect(karung.cells[1]).toHaveTextContent("30 Oktober 2026#95");
    expect(karung.cells[2]).toHaveTextContent(/^Toko A$/);
    expect(kiloan.cells[1]).toHaveTextContent("22 Oktober 2026#94");
    expect(kiloan.cells[3]).toHaveTextContent(/^Rojolele$/);

    // The detail of a row holds only its own purchases.
    fireEvent.click(kiloan);
    const detail = await screen.findByRole("dialog", { name: "Beras" });
    expect(detail).toHaveTextContent("2 history pembelian");
    expect(within(detail).getAllByRole("row").slice(1).map((row) => row.cells[0].textContent)).toEqual([
      expect.stringContaining("22 Oktober 2026"),
      expect.stringContaining("10 Oktober 2026"),
    ]);
  });

  it("shows item detail with history, activity log and admin actions", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.deletePurchaseItem.mockResolvedValue({ data: { success: true } });
    await openGulaDetail();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("2 history pembelian")).toBeInTheDocument();
    expect(dialog).toHaveTextContent("Rp 36.250");
    expect(dialog).toHaveTextContent("Rp 15 / gr");

    fireEvent.click(within(dialog).getAllByRole("button", { name: "Delete" })[1]);
    expect(window.confirm).toHaveBeenCalledWith("Hapus belanja Gula ini?");
    await waitFor(() => expect(api.deletePurchaseItem.mock.calls[0][0]).toBe(90));

    fireEvent.click(within(dialog).getByRole("button", { name: "Log Aktivitas" }));
    expect(dialog).toHaveTextContent("2.000 gr ditambahkan, harga Rp 15");
    expect(dialog).toHaveTextContent("400 gr -> 500 gr, Rp 20 -> Rp 15");
  });

  it("edits a purchase item from the total price", async () => {
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    await openGulaDetail();
    fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("button", { name: "Update" })[0]);

    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    // A line bought without a package has no Isi 1 Kemasan.
    expect(within(editForm).queryByLabelText("Isi 1 Kemasan")).not.toBeInTheDocument();
    const quantityInput = within(editForm).getByLabelText("Gramasi");
    const totalInput = within(editForm).getByLabelText("Harga Total");
    expect(totalInput).toHaveValue("30.000");
    const result = within(editForm).getByLabelText("Masuk stok");
    expect(result).toHaveTextContent("Masuk stok2.000 gr");
    expect(result).toHaveTextContent("Harga per grRp 15");
    expect(result).not.toHaveTextContent("Sebelumnya");
    fireEvent.change(quantityInput, { target: { value: "2,5" } });
    fireEvent.change(totalInput, { target: { value: "Rp 40.000" } });
    expect(result).toHaveTextContent("Masuk stok2,5 gr");
    expect(result).toHaveTextContent("Sebelumnya 2.000 gr");
    expect(result).toHaveTextContent("Harga per grRp 16.000");
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));

    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({ id: 91, quantity: 2.5, unit: "gr", unitPrice: 16000, total: 40000 })
    );
  });

  it("shows the merk of each purchase and lets admins change it", async () => {
    const [gula, ...otherLines] = postedNota(7).items;
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(7, { items: [{ ...gula, merkId: 3, merkName: "Gulaku" }, ...otherLines] })], total: 1, page: 1 } },
    });
    api.getMerks.mockResolvedValue({
      data: {
        data: [
          { id: 3, name: "Gulaku", rawItemIds: [5], supplyItemIds: [] },
          { id: 4, name: "Kapal Api", rawItemIds: [6], supplyItemIds: [] },
        ],
      },
    });
    api.getPurchases.mockResolvedValue({
      data: {
        data: {
          purchases: [],
          itemGroups: [{ ...itemGroups[0], histories: [history(91, { merkId: 3, merkName: "Gulaku" }), itemGroups[0].histories[1]] }],
          groupTotal: 1,
          totalSpending: 37500,
          total: 2,
        },
      },
    });
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    renderShopping();

    // Per Struk: the merk next to its barang.
    const nota = await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    expect(within(nota).getByText("Gula").closest("td")).toHaveTextContent("GulaGulaku");
    expect(within(nota).getByText("Kopi").closest("td")).toHaveTextContent(/^Kopi$/);

    // Per Item: a Merk column, "-" when none.
    fireEvent.click(screen.getByRole("button", { name: "Per Item" }));
    const row = (await screen.findByText("2 history")).closest("tr");
    expect(screen.getByRole("columnheader", { name: "Merk" })).toBeInTheDocument();
    expect(row.cells[3]).toHaveTextContent("Gulaku");
    fireEvent.click(row);
    const detail = await screen.findByRole("dialog", { name: "Gula" });
    const [latest, older] = within(detail).getAllByRole("row").slice(1);
    expect(latest.cells[2]).toHaveTextContent("Gulaku");
    expect(older.cells[2]).toHaveTextContent(/^-$/);

    // A new merk typed in the edit is sent by name.
    fireEvent.click(within(detail).getAllByRole("button", { name: "Update" })[0]);
    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    const merk = editForm.querySelector('select[aria-label="Merk"]');
    expect(merk).toHaveValue("3");
    expect(groupsOf(merk)).toEqual([["Pernah dibeli", ["Gulaku"]], ["Merk lain", ["Kapal Api"]]]);
    await act(async () => {
      $(merk).trigger($.Event("select2:select", { params: { data: { id: "new:Rose Brand", text: "Rose Brand", newTag: true } } }));
    });
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({
        id: 91,
        quantity: 2000,
        unit: "gr",
        unitPrice: 15,
        total: 30000,
        merkId: "",
        merkName: "Rose Brand",
      })
    );
  });

  it("lays each barang of Tambah Belanja in a small card that grows downward, with its own Catatan", async () => {
    renderShopping(true);
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    // Every field keeps its own label in the card: no row of column titles to stretch across.
    const [line] = within(form).getAllByTestId("purchase-line");
    const labels = Array.from(line.querySelectorAll("span.text-xs"), (label) =>
      label.textContent.replace(/\s+/g, " ").trim()
    ).filter((text) => !text.startsWith("("));
    expect(labels).toEqual([
      "Kategori", "Nama Barang", "Merk (opsional)", "Gramasi", "Satuan", "Harga Total", "Catatan (opsional)", "Jumlah",
    ]);
    expect(form.querySelector(".uppercase.tracking-wide.lg\\:grid")).toBeNull();
    // No "Barang 1" heading or Hapus text: an icon in the card.
    expect(within(form).queryByText("Barang 1")).not.toBeInTheDocument();
    expect(within(form).getByRole("button", { name: "Hapus barang 1" })).toBeDisabled();
    fireEvent.change(within(form).getByLabelText("Catatan barang 1"), { target: { value: "untuk event" } });
    expect(within(form).getByLabelText("Catatan barang 1")).toHaveValue("untuk event");
    expect(within(form).getByLabelText("Catatan barang 1")).toHaveAttribute("maxLength", "255");
    // The nota's own Catatan stays apart.
    expect(within(form).getByLabelText("Catatan (opsional)")).toHaveValue("");
    fireEvent.click(within(form).getByRole("button", { name: "+ Tambah Barang" }));
    expect(within(form).getAllByTestId("purchase-line")).toHaveLength(2);
    expect(within(form).getByLabelText("Catatan barang 2")).toHaveValue("");
    fireEvent.click(within(form).getByRole("button", { name: "Hapus barang 2" }));
    expect(within(form).getAllByTestId("purchase-line")).toHaveLength(1);
  });

  it("shows the catatan of a barang under its name and lets admins change it", async () => {
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    const nota = postedNota(7);
    nota.items[0] = { ...nota.items[0], note: "untuk event Sabtu" };
    api.getPurchaseNotas.mockResolvedValue({ data: { data: { notas: [nota], total: 1, page: 1 } } });
    renderShopping(true);
    const struk = await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    expect(within(struk).getByText("Gula").closest("td")).toHaveTextContent("untuk event Sabtu");
    expect(within(struk).getByText("Kopi").closest("td")).not.toHaveTextContent("untuk event");
    fireEvent.click(within(struk).getByText("Gula").closest("tr"));
    const detail = screen.getByRole("dialog", { name: "Detail Struk #7 Pasar Uji" });
    expect(within(detail).getByText("Catatan: untuk event Sabtu")).toBeInTheDocument();

    fireEvent.click(within(detail).getByRole("button", { name: "Ubah Gula" }));
    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    const note = within(editForm).getByLabelText("Catatan barang");
    expect(note).toHaveValue("untuk event Sabtu");
    fireEvent.change(note, { target: { value: "  untuk event Minggu " } });
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({
        id: 71, quantity: 2000, unit: "gr", unitPrice: 15, total: 30000, note: "untuk event Minggu",
      })
    );
  });

  it("hides admin actions for cashiers and validates an empty purchase form", async () => {
    const { unmount } = await openGulaDetail(false);
    expect(screen.queryByRole("button", { name: "Update" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    // Back to the Detail Struk of the nota, without actions either.
    expect(screen.queryByRole("button", { name: "Update" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tutup" }));
    // Kasir may write a draft nota but not post it.
    fireEvent.click(screen.getByRole("button", { name: "Tambah Belanja" }));
    expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Simpan Draft" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan & Posting" })).not.toBeInTheDocument();
    unmount();

    renderShopping(true);
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    // The gramasi is in the stock unit: no Isi per Kemasan to fill.
    expect(within(form).queryByText("Isi per Kemasan")).not.toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText("Catatan (opsional)"), { target: { value: "draft note" } });
    fireEvent.change(within(form).getByLabelText("Gramasi"), { target: { value: "1/2" } });
    fireEvent.change(within(form).getByLabelText("Harga Total"), { target: { value: "15000" } });
    expect(form).toHaveTextContent("Total: Rp 15.000");
    // Required inputs are filled; supplier and item are still missing.
    fireEvent.click(screen.getByRole("button", { name: "Simpan & Posting" }));
    expect(await screen.findByText("Lengkapi toko, barang, gramasi, satuan, dan harga total.")).toBeInTheDocument();
    expect(api.savePurchase).not.toHaveBeenCalled();

    // The draft survives closing and reopening the form.
    fireEvent.click(screen.getByRole("button", { name: "Tutup form" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah Belanja" }));
    expect(screen.getByDisplayValue("draft note")).toBeInTheDocument();
  });

  it("offers only the Satuan that fit the bahan: a bahan stocked in galon is bought in galon", async () => {
    renderWithProviders(
      <ShoppingManagement stockItems={[...stockItems, { id: 9, name: "Air Isi Ulang", unit: "galon" }]} isAdmin />
    );
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    const unitOptions = () => Array.from(within(form).getByLabelText("Satuan").options, (option) => option.value).filter(Boolean);
    // A new line takes any unit.
    expect(unitOptions()).toEqual(["gr", "pcs", "ml"]);

    // Picking the bahan sets its stock unit, the only one offered (ml cannot become galon).
    const item = form.querySelector('select[aria-label="Pilih bahan baku"]');
    act(() => {
      $(item).val("9").trigger($.Event("select2:select", { params: { data: { id: "9", text: "Air Isi Ulang" } } }));
    });
    await waitFor(() => expect(within(form).getByLabelText("Satuan")).toHaveValue("galon"));
    expect(unitOptions()).toEqual(["galon"]);
    // The stock unit is a hint on the Gramasi, no line of text under the barang.
    expect(within(form).getByLabelText("Gramasi")).toHaveAttribute("title", "Satuan stok: galon");
    expect(form).not.toHaveTextContent("Isi gramasi sesuai satuan stok");
  });

  it("offers the merk bought for the barang first once it is picked", async () => {
    api.getMerks.mockResolvedValue({
      data: {
        data: [
          { id: 3, name: "Gulaku", rawItemIds: [5], supplyItemIds: [] },
          { id: 4, name: "Kapal Api", rawItemIds: [6], supplyItemIds: [] },
          { id: 7, name: "Rose Brand", rawItemIds: [5], supplyItemIds: [2] },
        ],
      },
    });
    renderShopping();
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    const merk = () => form.querySelector('select[aria-label="Merk barang 1"]');
    // No barang yet: every merk, ungrouped.
    await waitFor(() =>
      expect(Array.from(merk().options, (option) => option.text).filter(Boolean)).toEqual(["Gulaku", "Kapal Api", "Rose Brand"])
    );
    expect(groupsOf(merk())).toEqual([]);

    const item = form.querySelector('select[aria-label="Pilih bahan baku"]');
    act(() => {
      $(item).val("5").trigger($.Event("select2:select", { params: { data: { id: "5", text: "Gula" } } }));
    });
    await waitFor(() =>
      expect(groupsOf(merk())).toEqual([["Pernah dibeli", ["Gulaku", "Rose Brand"]], ["Merk lain", ["Kapal Api"]]])
    );
    // A merk inside a group is picked like any other.
    act(() => {
      $(merk()).val("7").trigger($.Event("select2:select", { params: { data: { id: "7", text: "Rose Brand" } } }));
    });
    await waitFor(() => expect(merk()).toHaveValue("7"));
  });

  it("opens Tambah Belanja at once with the bahan a Catat Masak is short of", async () => {
    const bahan = [...stockItems, { id: 10, name: "Air Galon", unit: "pcs" }];
    renderWithProviders(
      <ShoppingManagement
        stockItems={bahan}
        isAdmin
        restockItems={[{ stockItemId: 5, unit: "gr" }, { stockItemId: 10, unit: "pcs" }]}
      />
    );
    const form = await screen.findByRole("dialog");
    expect(form).toHaveTextContent("Tambah Belanja");
    const items = Array.from(form.querySelectorAll('select[aria-label="Pilih bahan baku"]'));
    // A line per bahan, picked.
    await waitFor(() => expect(items.map((select) => select.value)).toEqual(["5", "10"]));
    expect(Array.from(form.querySelectorAll('select[aria-label="Satuan"]'), (select) => select.value)).toEqual(["gr", "pcs"]);
  });

  it("only picks a bahan baku in Tambah Belanja: one list, no new name", async () => {
    renderWithProviders(
      <ShoppingManagement stockItems={[...stockItems, { id: 10, name: "Aqua Botol", unit: "pcs" }]} isAdmin />
    );
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    expect(form).not.toHaveTextContent('Pilih "Buat"');
    const item = form.querySelector('select[aria-label="Pilih bahan baku"]');
    expect(Array.from(item.options, (option) => option.text).filter(Boolean)).toEqual(["Gula", "Aqua Botol"]);
    expect(item.querySelector("optgroup")).toBeNull();

    // A name not in the list makes nothing: it is added in Stok Bahan first.
    $(item).select2("open");
    $(document.querySelector(".select2-search__field")).val("Cabe Rawit").trigger("input");
    expect(await screen.findByText('Bahan baku "Cabe Rawit" tidak ada. Tambah dulu di Stok Bahan.')).toBeInTheDocument();
    expect(screen.queryByText(/Buat/)).not.toBeInTheDocument();
    $(item).select2("close");
  });

  it("pays from the first payment source and shows its saldo after the purchase", async () => {
    renderShopping(true);
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    expect(within(form).getByText("Informasi Nota")).toBeInTheDocument();

    const balance = await within(form).findByTestId("payment-source-balance");
    const sourceSelect = within(form).getByLabelText("Sumber Pembayaran");
    expect(sourceSelect).toHaveValue("1");
    expect(Array.from(sourceSelect.options, (option) => option.text)).toEqual([
      "",
      "Kasir (Tunai) (Rp 85.000)",
      "Niskala (Rp 10.000)",
    ]);
    expect(balance).toHaveTextContent("Saldo Rp 85.000, setelah belanja Rp 85.000");
    fireEvent.change(within(form).getByLabelText("Harga Total"), { target: { value: "95000" } });
    expect(balance).toHaveTextContent("setelah belanja -Rp 10.000");
    expect(within(balance).getByText("-Rp 10.000")).toHaveClass("text-red-400");
  });

  it("adds bukti nota from the camera or the gallery", async () => {
    renderShopping(true);
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    const camera = within(form).getByLabelText("Ambil foto bukti nota");
    const gallery = within(form).getByLabelText("Unggah foto bukti nota");
    expect(camera).toHaveAttribute("capture", "environment");
    expect(camera).toHaveAttribute("accept", "image/*");
    expect(gallery).toHaveAttribute("multiple");
    expect(gallery).not.toHaveAttribute("capture");

    fireEvent.change(camera, { target: { files: [photo("kamera.jpg")] } });
    expect(await within(form).findByAltText("Bukti nota 1")).toHaveAttribute("src", "blob:kamera.jpg");
    fireEvent.change(gallery, { target: { files: [photo("galeri.png", "image/png"), photo("catatan.pdf", "application/pdf")] } });
    expect(await within(form).findByAltText("Bukti nota 2")).toHaveAttribute("src", "blob:galeri.png");
    expect(await screen.findByText("Hanya file foto yang bisa dipakai sebagai bukti nota.")).toBeInTheDocument();
    expect(form).toHaveTextContent("2 / 5 foto");

    fireEvent.click(within(form).getByRole("button", { name: "Hapus foto bukti 1" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:kamera.jpg");
    expect(within(form).getAllByRole("img")).toHaveLength(1);

    fireEvent.change(gallery, { target: { files: [1, 2, 3, 4, 5].map((n) => photo(`foto-${n}.jpg`)) } });
    await waitFor(() => expect(within(form).getAllByRole("img")).toHaveLength(5));
    expect(await screen.findByText("Maksimal 5 foto bukti per belanja.")).toBeInTheDocument();
    expect(camera).toBeDisabled();
  });

  it("shows the bukti nota of a purchase and lets admins delete one", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.deletePurchaseAttachment.mockResolvedValue({ data: { success: true } });
    await openGulaDetail(true);
    const history = screen.getByRole("dialog");
    expect(within(history).getByRole("button", { name: "+ Bukti" })).toBeInTheDocument();
    fireEvent.click(within(history).getByRole("button", { name: "Bukti (2)" }));

    const dialog = screen.getByRole("dialog", { name: "Bukti Nota #7" });
    expect(within(dialog).getByAltText("Bukti nota 1 belanja #7").getAttribute("src")).toMatch(/\/api\/shopping\/purchase-attachments\/3$/);
    expect(within(dialog).getByText("kuitansi.jpg")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Hapus bukti nota 2" }));
    expect(window.confirm).toHaveBeenCalledWith("Hapus bukti nota 2 dari belanja #7?");
    await waitFor(() => expect(api.deletePurchaseAttachment.mock.calls[0][0]).toBe(4));

    // Escape closes only the bukti dialog.
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Bukti Nota #7" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent("2 history pembelian");
  });

  it("lets cashiers view bukti nota without changing them", async () => {
    await openGulaDetail(false);
    expect(screen.queryByRole("button", { name: "+ Bukti" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Bukti (2)" }));
    const dialog = screen.getByRole("dialog", { name: "Bukti Nota #7" });
    expect(within(dialog).getAllByRole("img")).toHaveLength(2);
    expect(within(dialog).queryByRole("button", { name: /Hapus bukti/ })).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Ambil foto bukti nota")).not.toBeInTheDocument();
    // Kasir get the sources (without saldo) for their draft nota.
    expect(api.getPaymentSources).toHaveBeenCalled();
  });

  it("lists each nota with its barang and the TOTAL PENGELUARAN of all pages, paged and searchable", async () => {
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(7, { attachments: receipts })], total: 12, totalSpending: 30227346, page: 1 } },
    });
    renderShopping();

    const nota = await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    // Per Struk first; Per Item is the other view.
    const views = screen.getByRole("group", { name: "Tampilan riwayat" });
    expect(within(views).getAllByRole("button").map((button) => button.textContent)).toEqual(["Per Struk", "Per Item"]);
    expect(within(views).getByRole("button", { name: "Per Struk" })).toHaveAttribute("aria-pressed", "true");
    expect(nota).toHaveTextContent("Pasar Uji15 September 2026 · Nota #7 · Dibuat Kasir Uji · Diposting Admin Uji");
    expect(nota).toHaveTextContent("Catatan: Belanja mingguan");
    expect(within(nota).getByRole("button", { name: "Bukti (2)" })).toBeInTheDocument();
    // Each barang on its own row; the sumber pembayaran once for the nota.
    const gula = within(nota).getByText("Gula").closest("tr");
    // No Masuk Stok / COGS Setelah columns here; the barang detail shows the COGS.
    expect(Array.from(gula.cells, (cell) => cell.textContent)).toEqual(["Gula", "Kasir (Tunai)", "2.000 gr", "Rp 15", "Rp 30.000", "UbahHapus"]);
    expect(screen.queryByRole("columnheader", { name: "Masuk Stok" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "COGS Setelah" })).not.toBeInTheDocument();
    expect(within(nota).getByText("Kopi").closest("tr")).toHaveTextContent("1 kgRp 50.000Rp 50.000");
    // The Grand Total of every nota (12, on 2 pages) closes the table, under Jumlah.
    const footer = screen.getByText("TOTAL PENGELUARAN").closest("tr");
    expect(Array.from(footer.cells, (cell) => cell.textContent)).toEqual([`TOTAL PENGELUARAN12 nota · Bulan Ini (${rangeLabel(thisMonth)})`, "Rp 30.227.346", ""]);
    expect(footer.cells[0].colSpan).toBe(4);
    expect(within(nota).getAllByText("Kasir (Tunai)")).toHaveLength(1);
    expect(within(nota).getByText("Kopi").closest("tr")).toHaveTextContent("1 kgRp 50.000Rp 50.000");
    expect(within(nota).getByText("Ongkir").closest("tr")).toHaveTextContent("Ongkir1Rp 10.000Rp 10.000");
    expect(within(nota).getByText("Diskon Nota (10%)").closest("tr")).toHaveTextContent("-Rp 10.000");
    expect(within(nota).getByText("PPN 11%").closest("tr")).toHaveTextContent("Rp 11.000");
    expect(within(nota).getByText("Total").closest("tr")).toHaveTextContent("TotalRp 111.000");
    expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...thisMonth });
    expect(api.getPurchases).not.toHaveBeenCalled();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Berikutnya" }));
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 2, ...thisMonth }));
    fireEvent.change(screen.getByLabelText("Cari riwayat belanja"), { target: { value: "kop" } });
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "kop", page: 1, ...thisMonth }));
    expect(api.getPurchases).not.toHaveBeenCalled();
  });

  describe("Aksi of a nota", () => {
    const showNota = async (isAdmin = true, overrides = {}) => {
      api.getPurchaseNotas.mockResolvedValue({ data: { data: { notas: [postedNota(7, overrides)], total: 1, page: 1 } } });
      renderShopping(isAdmin);
      return screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    };
    // Select2 also labels its own widget, so pick the native <select>.
    const choose = (container, label, option) => {
      const select = within(container).getAllByLabelText(label).find((element) => element.tagName === "SELECT");
      act(() => {
        $(select).val(option.id).trigger($.Event("select2:select", { params: { data: option } }));
      });
    };

    it("is for admins only", async () => {
      const nota = await showNota(false);
      expect(screen.queryByRole("columnheader", { name: "Aksi" })).not.toBeInTheDocument();
      expect(within(nota).queryByRole("button", { name: /nota #7/ })).not.toBeInTheDocument();
    });

    it("Ubah changes the tanggal, sending only what changed, and lists the nota again", async () => {
      api.updatePostedNota.mockResolvedValue({ data: { success: true } });
      const nota = await showNota();
      fireEvent.click(within(nota).getByRole("button", { name: "Ubah nota #7" }));
      // The nota itself (Detail Struk) stays closed.
      const dialog = screen.getByRole("dialog", { name: "Ubah Nota #7" });
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
      expect(within(dialog).getByRole("button", { name: "Simpan" })).toBeDisabled();

      expect(within(dialog).getByLabelText("Tanggal")).toHaveValue("2026-09-15");
      fireEvent.change(within(dialog).getByLabelText("Tanggal"), { target: { value: "2026-09-10" } });
      const asked = api.getPurchaseNotas.mock.calls.length;
      fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
      await waitFor(() => expect(api.updatePostedNota.mock.calls[0][0]).toEqual({ kind: "raw", id: 7, date: "2026-09-10" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await waitFor(() => expect(api.getPurchaseNotas.mock.calls.length).toBeGreaterThan(asked));
    });

    it("Ubah changes the sumber pembayaran and the catatan, and takes a toko still to be made", async () => {
      api.updatePostedNota.mockResolvedValue({ data: { success: true } });
      const nota = await showNota();
      fireEvent.click(within(nota).getByRole("button", { name: "Ubah nota #7" }));
      const dialog = screen.getByRole("dialog", { name: "Ubah Nota #7" });
      choose(dialog, "Sumber Pembayaran", { id: "2", text: "Niskala" });
      choose(dialog, "Toko / Sumber", { id: "new:Toko Baru", text: "Toko Baru", newTag: true });
      fireEvent.change(within(dialog).getByLabelText("Catatan (opsional)"), { target: { value: "" } });
      await waitFor(() => expect(within(dialog).getByRole("button", { name: "Simpan" })).toBeEnabled());
      await act(async () => {});
      fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
      await waitFor(() =>
        expect(api.updatePostedNota.mock.calls[0][0]).toEqual({ kind: "raw", id: 7, suplierName: "Toko Baru", paymentSourceId: 2, note: "" })
      );
    });

    it("Hapus asks first, deletes only that nota, and keeps the question open when the server refuses", async () => {
      api.deletePostedNota
        .mockRejectedValueOnce({ response: { data: { message: "Stok Gula sudah terpakai." } } })
        .mockResolvedValueOnce({ data: { success: true } });
      const nota = await showNota();
      fireEvent.click(within(nota).getByRole("button", { name: "Hapus nota #7" }));
      const dialog = screen.getByRole("dialog", { name: "Hapus Nota #7?" });
      expect(dialog).toHaveTextContent("Pasar UjiRp 111.00015 September 2026Gula, Kopi, Teh, Susu");
      fireEvent.click(within(dialog).getByRole("button", { name: "Batal" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(api.deletePostedNota).not.toHaveBeenCalled();

      fireEvent.click(within(nota).getByRole("button", { name: "Hapus nota #7" }));
      const confirm = () => fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Hapus" }));
      confirm();
      expect(await screen.findByText("Stok Gula sudah terpakai.")).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Hapus Nota #7?" })).toBeInTheDocument();
      confirm();
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(api.deletePostedNota.mock.calls.map(([sent]) => sent)).toEqual([
        { kind: "raw", id: 7, wholeStruk: false },
        { kind: "raw", id: 7, wholeStruk: false },
      ]);
    });

    it("shows in the History what an Ubah changed, and a nota since deleted", async () => {
      const log = (id, overrides) => ({
        id: `raw-${id}`, kind: "Bahan Baku", itemName: "Nota #7", supplierName: "Pasar Uji", userName: "Admin", createdAt: "2026-12-19T03:00:00Z", ...overrides,
      });
      const before = { date: "2026-12-17", supplierName: "Pasar Uji", paymentMethod: "Niskala", note: "" };
      api.getShoppingActivityLogs.mockResolvedValue({
        data: { data: { logs: [
          log(2, { action: "delete", itemName: "Gula", oldData: { quantity: 2000, unit: "gr", unitPrice: 15, nota: before } }),
          log(1, { action: "edit", oldData: { nota: before }, newData: { nota: { ...before, date: "2026-12-10", note: "Cup" } } }),
        ], total: 2, page: 1, pageSize: 10 } },
      });
      await showNota();
      fireEvent.click(screen.getByRole("button", { name: "History" }));
      const dialog = await screen.findByRole("dialog", { name: "History Belanja" });
      expect(await within(dialog).findByText("Tanggal 17 Desember 2026 -> 10 Desember 2026, Catatan - -> Cup")).toBeInTheDocument();
      expect(within(dialog).getByText("2.000 gr dihapus")).toBeInTheDocument();
    });
  });

  it("opens the Detail Struk of a nota: its lines, ongkir, diskon, PPN and total, with admin actions", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(7, { attachments: receipts })], total: 1, page: 1 } },
    });
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    api.deletePurchaseItem.mockResolvedValue({ data: { success: true } });
    renderShopping();
    const nota = await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    // Anywhere on the nota opens it, its Ongkir line too.
    fireEvent.click(within(nota).getByText("Ongkir").closest("tr"));

    const dialog = screen.getByRole("dialog", { name: "Detail Struk #7 Pasar Uji" });
    // Laid out like the struk: the toko, each barang (qty × harga, jumlah),
    // subtotal, ongkir, diskon, PPN, the TOTAL, and how it was paid.
    expect(within(dialog).getByRole("heading", { name: "Pasar Uji" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("15 September 2026 · Nota #7");
    const lines = within(within(dialog).getByRole("list", { name: "Daftar barang" })).getAllByRole("listitem");
    expect(lines.map((line) => line.textContent)).toEqual([
      "GulaRp 30.0002.000 gr × Rp 15RiwayatUbahHapus",
      "KopiRp 50.0001 kg × Rp 50.000RiwayatUbahHapus",
      "TehRp 15.000500 gr × Rp 30RiwayatUbahHapus",
      "SusuRp 5.0001 liter × Rp 5.000RiwayatUbahHapus",
    ]);
    expect(dialog).toHaveTextContent(
      "SubtotalRp 100.000OngkirRp 10.000Diskon Nota (10%)-Rp 10.000PPN 11%Rp 11.000TOTALRp 111.000"
    );
    expect(dialog).toHaveTextContent("Dibayar dari Kasir (Tunai)");
    expect(dialog).toHaveTextContent("Dibuat Kasir Uji · Diposting Admin Uji");
    expect(dialog).toHaveTextContent("Catatan: Belanja mingguan");
    // Stok and COGS stay in the Riwayat of a barang, fetched only when asked for.
    expect(dialog).not.toHaveTextContent("COGS");
    expect(api.getPurchases).not.toHaveBeenCalledWith(expect.objectContaining({ itemId: 5 }));

    // Lines change or go from here.
    fireEvent.click(within(dialog).getByRole("button", { name: "Ubah Kopi" }));
    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    // Kopi is stocked in gr; the line keeps the kg it was bought in.
    const satuan = Array.from(within(editForm).getByLabelText("Satuan").options, (option) => option.value);
    expect(satuan.filter(Boolean)).toEqual(["gr", "kg", "pcs"]);
    expect(within(editForm).getByLabelText("Masuk stok")).toHaveTextContent("1 kg = 1.000 gr");
    fireEvent.change(within(editForm).getByLabelText("Harga Total"), { target: { value: "60000" } });
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({ id: 72, quantity: 1, unit: "kg", unitPrice: 60000, total: 60000 })
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Hapus Teh" }));
    expect(window.confirm).toHaveBeenCalledWith("Hapus belanja Teh ini?");
    await waitFor(() => expect(api.deletePurchaseItem.mock.calls[0][0]).toBe(73));

    // Its bukti open on top; Escape closes only them.
    fireEvent.click(within(dialog).getByRole("button", { name: "Bukti (2)" }));
    expect(within(screen.getByRole("dialog", { name: "Bukti Nota #7" })).getByText("kuitansi.jpg")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Bukti Nota #7" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Detail Struk #7 Pasar Uji" })).toBeInTheDocument();

    // Riwayat opens the barang across every nota (stok, COGS, riwayat, log),
    // kept to this barang; closing it comes back to the struk.
    fireEvent.click(within(dialog).getByRole("button", { name: "Riwayat Gula" }));
    const item = await screen.findByRole("dialog", { name: "Gula" });
    expect(api.getPurchases).toHaveBeenLastCalledWith({ itemId: 5, page: 1 });
    expect(within(item).getByText("2 history pembelian")).toBeInTheDocument();
    expect(item).toHaveTextContent("COGS Sekarang");
    expect(item).toHaveTextContent("Rp 36.250");
    expect(within(item).getByRole("columnheader", { name: "COGS Setelah" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Detail Struk #7 Pasar Uji" })).not.toBeInTheDocument();
    fireEvent.click(within(item).getByRole("button", { name: "Tutup" }));
    expect(screen.getByRole("dialog", { name: "Detail Struk #7 Pasar Uji" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // The bukti button on the nota heading opens only the bukti.
    fireEvent.click(within(nota).getByRole("button", { name: "Bukti (2)" }));
    expect(screen.getByRole("dialog", { name: "Bukti Nota #7" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Detail Struk #7 Pasar Uji" })).not.toBeInTheDocument();
  });

  it("keeps a line deleted from a posted nota on its struk, struck through and out of the total", async () => {
    const espresso = { id: 13, itemName: "ESPRESSO", quantity: 2000, unit: "gr", unitPrice: 172.7, total: 345400, deletedBy: "admin", deletedAt: "2026-11-03 10:43:16" };
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(11, { supplierName: "Shopee", subtotal: 0, shippingCost: 0, discountAmount: 0, discountValue: 0, taxPercent: 0, taxAmount: 0, total: 0, items: [], deletedItems: [espresso] })], total: 1, page: 1 } },
    });
    renderShopping();
    const nota = await screen.findByRole("rowgroup", { name: "Nota #11 Shopee" });
    expect(nota).toHaveTextContent("ESPRESSODihapus admin · 3 November 2026 10:43");
    expect(nota).not.toHaveTextContent("Semua barang nota ini sudah dihapus.");
    expect(within(nota).getByText("ESPRESSO")).toHaveClass("line-through");

    fireEvent.click(within(nota).getByText("ESPRESSO"));
    const dialog = screen.getByRole("dialog", { name: "Detail Struk #11 Shopee" });
    const lines = within(within(dialog).getByRole("list", { name: "Daftar barang" })).getAllByRole("listitem");
    // No Riwayat / Ubah / Hapus: the line is gone from stock and saldo.
    expect(lines.map((line) => line.textContent)).toEqual([
      "ESPRESSORp 345.4002.000 gr × Rp 173Dihapus admin · 3 November 2026 10:43",
    ]);
    expect(dialog).toHaveTextContent("TOTALRp 0");
  });

  it("shows a line bought by the dus with its isi and lets admins change the isi", async () => {
    const aquaLine = { id: 95, stockItemId: 6, itemName: "Aqua 600ml", quantity: 2, unit: "dus", packSize: 24, packUnit: "botol", unitPrice: 50000, total: 100000, costTotal: 100000, stockQuantity: 48, stockUnit: "botol" };
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(9, { subtotal: 100000, shippingCost: 0, discountAmount: 0, discountValue: 0, taxPercent: 0, taxAmount: 0, total: 100000, items: [aquaLine] })], total: 1, page: 1 } },
    });
    const aquaGroup = {
      ...itemGroups[0],
      stockItemId: 6,
      itemName: "Aqua 600ml",
      stock: 48,
      stockUnit: "botol",
      purchaseCount: 1,
      histories: [history(95, { itemName: "Aqua 600ml", quantity: 2, unit: "dus", packSize: 24, unitPrice: 50000, total: 100000, stockQuantity: 48, stockUnit: "botol", stockAverageCost: 2083, stockValueAfter: 100000 })],
      logs: [],
    };
    api.getPurchases.mockResolvedValue({ data: { data: { purchases: [], itemGroups: [aquaGroup], groupTotal: 1, total: 1 } } });
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    renderShopping();

    const nota = await screen.findByRole("rowgroup", { name: "Nota #9 Pasar Uji" });
    const row = within(nota).getByText("Aqua 600ml").closest("tr");
    expect(row).toHaveTextContent("2 dus (isi 24 botol)");
    fireEvent.click(row);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("2 dus (isi 24 botol) × Rp 50.000");
    fireEvent.click(within(dialog).getByRole("button", { name: "Ubah Aqua 600ml" }));

    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    // dus cannot become botol: its isi is asked, and the result shows the sum.
    expect(within(editForm).getByLabelText("Jumlah")).toHaveValue("2");
    expect(within(editForm).getByLabelText("Satuan")).toHaveValue("dus");
    expect(editForm).toHaveTextContent("Isi 1 dus (botol)");
    expect(within(editForm).getByLabelText("Isi per satuan")).toHaveValue("24");
    const result = within(editForm).getByLabelText("Masuk stok");
    expect(result).toHaveTextContent("2 dus × 24 botol = 48 botol");
    fireEvent.change(within(editForm).getByLabelText("Isi per satuan"), { target: { value: "12" } });
    expect(result).toHaveTextContent("2 dus × 12 botol = 24 botol");
    expect(result).toHaveTextContent("Sebelumnya 48 botol");
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({ id: 95, quantity: 2, unit: "dus", packSize: 12, unitPrice: 50000, total: 100000 })
    );
  });

  it("edits a minyak line saved as 10 ml isi 1.000 ml into 10 pcs isi 1.000 ml", async () => {
    const minyakLine = { id: 96, stockItemId: 7, itemName: "Minyak", quantity: 10, unit: "ml", packSize: 1000, packUnit: "ml", unitPrice: 20200, total: 202000, costTotal: 202000, stockQuantity: 10000, stockUnit: "ml" };
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(9, { subtotal: 202000, shippingCost: 0, discountAmount: 0, discountValue: 0, taxPercent: 0, taxAmount: 0, total: 202000, items: [minyakLine] })], total: 1, page: 1 } },
    });
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    renderShopping();

    const nota = await screen.findByRole("rowgroup", { name: "Nota #9 Pasar Uji" });
    fireEvent.click(within(nota).getByText("Minyak").closest("tr"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ubah Minyak" }));
    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    // ml needs no isi: the line opens as what it put into stock.
    expect(within(editForm).getByLabelText("Gramasi")).toHaveValue("10000");
    expect(within(editForm).queryByLabelText("Isi per satuan")).not.toBeInTheDocument();
    const satuan = within(editForm).getByLabelText("Satuan");
    expect(Array.from(satuan.options, (option) => option.value).filter(Boolean)).toEqual(["ml", "pcs"]);

    act(() => {
      $(satuan).val("pcs").trigger($.Event("select2:select", { params: { data: { id: "pcs", text: "pcs" } } }));
    });
    fireEvent.change(within(editForm).getByLabelText("Jumlah"), { target: { value: "10" } });
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Isi 1 pcs wajib diisi, mis. 1000.")).toBeInTheDocument();
    fireEvent.change(within(editForm).getByLabelText("Isi per satuan"), { target: { value: "1000" } });
    expect(within(editForm).getByLabelText("Masuk stok")).toHaveTextContent("10 pcs × 1.000 ml = 10.000 ml");
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({ id: 96, quantity: 10, unit: "pcs", packSize: 1000, unitPrice: 20200, total: 202000 })
    );
  });

  it("weighs a cabai counted in pcs: 1 pcs edited to 250 gr moves its stock to gr", async () => {
    const cabaiLine = { id: 97, stockItemId: 8, itemName: "Cabai", quantity: 1, unit: "pcs", unitPrice: 10000, total: 10000, costTotal: 10000, stockQuantity: 1, stockUnit: "pcs" };
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(10, { subtotal: 10000, shippingCost: 0, discountAmount: 0, discountValue: 0, taxPercent: 0, taxAmount: 0, total: 10000, items: [cabaiLine] })], total: 1, page: 1 } },
    });
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    renderShopping();

    const nota = await screen.findByRole("rowgroup", { name: "Nota #10 Pasar Uji" });
    fireEvent.click(within(nota).getByText("Cabai").closest("tr"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ubah Cabai" }));
    const editForm = screen.getByText(/^Edit Belanja/).closest("form");
    const satuan = within(editForm).getByLabelText("Satuan");
    expect(Array.from(satuan.options, (option) => option.value).filter(Boolean)).toEqual(["pcs", "gr", "ml"]);
    expect(within(editForm).getByLabelText("Masuk stok")).not.toHaveTextContent("Satuan stok");

    act(() => {
      $(satuan).val("gr").trigger($.Event("select2:select", { params: { data: { id: "gr", text: "gr" } } }));
    });
    fireEvent.change(within(editForm).getByLabelText("Gramasi"), { target: { value: "250" } });
    // gr asks no isi: the bahan moves to gr, 1 pcs = what this line weighs.
    expect(within(editForm).queryByLabelText("Isi per satuan")).not.toBeInTheDocument();
    const result = within(editForm).getByLabelText("Masuk stok");
    expect(result).toHaveTextContent("Masuk stok250 gr");
    expect(result).toHaveTextContent("Sebelumnya 1 pcs");
    expect(result).toHaveTextContent("Satuan stokpcs → gr1 pcs = 250 gr");
    expect(result).toHaveTextContent("Harga per grRp 40");
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({ id: 97, quantity: 250, unit: "gr", unitPrice: 40, total: 10000 })
    );
  });

  it("shows a rekap belanja line (no Masuk Stok) as - and edits it without isi, satuan, gramasi or stock preview", async () => {
    // Recorded as spending only: stockQuantity null, the stock never moved.
    const rekap = { costTotal: 0, stockAverageCost: 0, stockValueAfter: 0, stockQuantity: null };
    const berasLine = { ...rekap, id: 98, stockItemId: 9, itemName: "Beras", quantity: 10, unit: "pcs", packSize: 1, packUnit: "kg", unitPrice: 13000, total: 130000, costTotal: 130000, stockUnit: "kg" };
    // Gramasi not known: 0, no harga satuan.
    const seladaLine = { ...rekap, id: 99, stockItemId: 10, itemName: "Selada", quantity: 0, unit: "", unitPrice: 10000, total: 10000, costTotal: 10000, stockUnit: "pcs" };
    api.getPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(11, { subtotal: 140000, shippingCost: 0, discountAmount: 0, discountValue: 0, taxPercent: 0, taxAmount: 0, total: 140000, items: [berasLine, seladaLine] })], total: 1, page: 1 } },
    });
    const seladaHistory = (id, quantity) =>
      history(id, { itemName: "Selada", quantity, unit: "", unitPrice: 10000, total: 10000 * quantity, stockQuantity: null, stockUnit: "pcs" });
    api.getPurchases.mockResolvedValue({
      data: { data: { purchases: [], itemGroups: [{ stockItemId: 10, itemName: "Selada", stock: 0, stockUnit: "pcs", averageCost: 0, stockValue: 0, purchaseCount: 2, histories: [seladaHistory(99, 1), seladaHistory(100, 2)], logs: [] }], groupTotal: 1, totalSpending: 30000, total: 1 } },
    });
    api.updatePurchaseItem.mockResolvedValue({ data: { success: true } });
    renderShopping();

    const nota = await screen.findByRole("rowgroup", { name: "Nota #11 Pasar Uji" });
    expect(Array.from(within(nota).getByText("Selada").closest("tr").cells, (cell) => cell.textContent)).toEqual(["Selada", "0", "-", "Rp 10.000"]);
    fireEvent.click(within(nota).getByText("Beras").closest("tr"));
    const struk = await screen.findByRole("dialog");
    expect(within(struk).getByText("Selada").closest("li")).toHaveTextContent(/Selada.*Rp 10\.0000RiwayatUbahHapus$/);
    fireEvent.click(within(struk).getByRole("button", { name: "Ubah Beras" }));
    let editForm = screen.getByText(/^Edit Belanja/).closest("form");
    expect(within(editForm).queryByLabelText("Masuk stok")).not.toBeInTheDocument();
    expect(within(editForm).queryByLabelText("Isi per satuan")).not.toBeInTheDocument();
    expect(within(editForm).getByLabelText("Jumlah")).toHaveValue("10");
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[0][0]).toEqual({ id: 98, quantity: 10, unit: "pcs", packSize: null, unitPrice: 13000, total: 130000 })
    );
    await waitFor(() => expect(screen.queryByText(/^Edit Belanja/)).not.toBeInTheDocument());

    // A sayur of unknown gramasi saves with no satuan and a gramasi of 0.
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Ubah Selada" }));
    editForm = screen.getByText(/^Edit Belanja/).closest("form");
    expect(within(editForm).getByLabelText("Jumlah")).toHaveValue("0");
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePurchaseItem.mock.calls[1][0]).toEqual({ id: 99, quantity: 0, unit: "", unitPrice: 10000, total: 10000 })
    );
    await waitFor(() => expect(screen.queryByText(/^Edit Belanja/)).not.toBeInTheDocument());
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Tutup" }));

    // Per Item: nothing went into stock.
    fireEvent.click(await screen.findByRole("button", { name: "Per Item" }));
    const row = (await screen.findByText("2 history")).closest("tr");
    expect(row.cells[4]).toHaveTextContent(/^3$/);
    expect(row.cells[5]).toHaveTextContent(/^-$/);
    fireEvent.click(row);
    const detail = screen.getByRole("dialog");
    const table = within(detail).getByRole("columnheader", { name: "Masuk Stok" }).closest("table");
    const column = Array.from(table.querySelectorAll("th")).findIndex((cell) => cell.textContent === "Masuk Stok");
    const firstLine = table.querySelector("tbody tr");
    expect(firstLine.cells[column]).toHaveTextContent(/^-$/);
  });

  it("lets kasir open a nota and its barang without admin actions", async () => {
    api.getPurchaseNotas.mockResolvedValue({ data: { data: { notas: [postedNota(8)], total: 1, page: 1 } } });
    renderShopping(false);
    const nota = await screen.findByRole("rowgroup", { name: "Nota #8 Pasar Uji" });
    expect(within(nota).queryByRole("button", { name: "+ Bukti" })).not.toBeInTheDocument();
    fireEvent.click(within(nota).getByRole("button", { name: "Gula" }));
    const struk = screen.getByRole("dialog", { name: "Detail Struk #8 Pasar Uji" });
    expect(within(struk).queryByRole("button", { name: "Ubah Gula" })).not.toBeInTheDocument();
    expect(within(struk).queryByRole("button", { name: "Hapus Gula" })).not.toBeInTheDocument();
    fireEvent.click(within(struk).getByRole("button", { name: "Riwayat Gula" }));
    const dialog = await screen.findByRole("dialog", { name: "Gula" });
    expect(within(dialog).getByText("2 history pembelian")).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Update" })).not.toBeInTheDocument();
  });
});

describe("purchase form submit", () => {
  const wrapper = hookWrapper;
  const fillAndSubmit = async (onSaved) => {
    const { result } = renderHook(
      () => usePurchaseForm({ suppliers: [{ id: 1, name: "Pasar Uji" }], stockItems, paymentSources: sources, onSaved }),
      { wrapper }
    );
    act(() => {
      result.current.setForm((current) => ({ ...current, suplierId: 1, note: "nota pasar" }));
      result.current.updateRow(result.current.rows[0].key, { stockItemId: 5, quantity: "2", unit: "gr", unitPrice: "30000" });
    });
    await act(() => result.current.addReceipts([photo("nota.jpg")]));
    await act(() => result.current.submit({ preventDefault() {} }));
    return result;
  };

  beforeEach(() => {
    receiptImages.compressReceiptImage.mockImplementation(async (file) => file);
    URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
    URL.revokeObjectURL = vi.fn();
    api.savePurchase.mockResolvedValue({ data: { data: { id: 44, total: 30000, balance: 55000 } } });
  });

  it("sends Isi per Kemasan: 2 dus isi 24 of an item, and the isi unit of a new one", async () => {
    const { result } = renderHook(
      () => usePurchaseForm({ suppliers: [{ id: 1, name: "Pasar Uji" }], stockItems, paymentSources: sources, onSaved: vi.fn() }),
      { wrapper }
    );
    let draft;
    act(() => {
      draft = result.current.createItem("Aqua Dus Baru", "Bahan Baku");
    });
    act(() => {
      result.current.setForm((current) => ({ ...current, suplierId: 1 }));
      result.current.updateRow(result.current.rows[0].key, { stockItemId: 5, quantity: "2", unit: "dus", packSize: "24", unitPrice: "100000" });
      result.current.addRow();
    });
    act(() => {
      result.current.updateRow(result.current.rows[1].key, {
        stockItemId: draft.id,
        quantity: "1",
        unit: "dus",
        packSize: "24",
        packUnit: "botol",
        unitPrice: "48000",
      });
    });
    // A bad isi is refused before anything is sent.
    act(() => result.current.updateRow(result.current.rows[0].key, { packSize: "dua" }));
    await act(() => result.current.submit({ preventDefault() {} }));
    expect(api.savePurchase).not.toHaveBeenCalled();
    act(() => result.current.updateRow(result.current.rows[0].key, { packSize: "24" }));
    await act(() => result.current.submit({ preventDefault() {} }));

    expect(api.savePurchase.mock.calls[0][0].items).toEqual([
      // The item keeps its stock unit (gr): no packUnit.
      { stockItemId: 5, quantity: 2, unit: "dus", packSize: 24, unitPrice: 50000, total: 100000 },
      { itemName: "Aqua Dus Baru", quantity: 1, unit: "dus", packSize: 24, packUnit: "botol", unitPrice: 48000, total: 48000 },
    ]);
  });

  it("sends the merk of each line: a saved one by id, a new one by name, none when empty", async () => {
    const { result } = renderHook(
      () =>
        usePurchaseForm({
          suppliers: [{ id: 1, name: "Pasar Uji" }],
          merks: [{ id: 3, name: "Gulaku" }],
          stockItems,
          paymentSources: sources,
          onSaved: vi.fn(),
        }),
      { wrapper }
    );
    expect(result.current.merkOptions).toEqual([{ id: 3, text: "Gulaku" }]);
    // A name already listed, in any case, is that merk.
    expect(result.current.createMerk("gulaku")).toEqual({ id: 3, text: "Gulaku" });
    let created;
    act(() => {
      created = result.current.createMerk("Kapal Api");
    });
    act(() => {
      result.current.setForm((current) => ({ ...current, suplierId: 1 }));
      result.current.updateRow(result.current.rows[0].key, { stockItemId: 5, merkId: 3, quantity: "2", unit: "gr", unitPrice: "30" });
      result.current.addRow();
      result.current.addRow();
    });
    act(() => {
      result.current.updateRow(result.current.rows[1].key, { stockItemId: 6, merkId: created.id, quantity: "1", unit: "kg", unitPrice: "50000" });
      result.current.updateRow(result.current.rows[2].key, { stockItemId: 7, quantity: "500", unit: "gr", unitPrice: "15000" });
    });
    await act(() => result.current.submit({ preventDefault() {} }));
    expect(
      api.savePurchase.mock.calls[0][0].items.map(({ stockItemId, merkId, merkName }) => ({ stockItemId, merkId, merkName }))
    ).toEqual([
      { stockItemId: 5, merkId: 3, merkName: undefined },
      { stockItemId: 6, merkId: undefined, merkName: "Kapal Api" },
      { stockItemId: 7, merkId: undefined, merkName: undefined },
    ]);

    // A draft comes back with its merk, even one the list does not have yet.
    act(() =>
      result.current.loadDraft({
        id: 9,
        kind: "raw",
        date: "2026-10-01",
        suplierId: 1,
        items: [{ stockItemId: 5, merkId: 8, merkName: "Rose Brand", quantity: 1, unit: "kg", total: 15000 }],
        attachments: [],
      })
    );
    expect(result.current.rows[0].merkId).toBe(8);
    expect(result.current.merkOptions).toContainEqual({ id: 8, text: "Rose Brand" });
  });

  it("groups the merk bought for a barang per Jenis Belanja", () => {
    const merks = [
      { id: 3, name: "Gulaku", rawItemIds: [5], supplyItemIds: [] },
      { id: 4, name: "Joyko", rawItemIds: [], supplyItemIds: [5] },
    ];
    const { result } = renderHook(() => useMerkOptions(merks));
    const gulaku = { id: 3, text: "Gulaku" };
    const joyko = { id: 4, text: "Joyko" };
    expect(result.current.optionsFor("raw", 5)).toEqual([
      { text: "Pernah dibeli", children: [gulaku] },
      { text: "Merk lain", children: [joyko] },
    ]);
    expect(result.current.optionsFor("supply", "5")).toEqual([
      { text: "Pernah dibeli", children: [joyko] },
      { text: "Merk lain", children: [gulaku] },
    ]);
    // A barang never bought with a merk, or none picked: the plain list.
    expect(result.current.optionsFor("raw", 9)).toEqual([gulaku, joyko]);
    expect(result.current.optionsFor("raw", "")).toBe(result.current.options);
    expect(result.current.optionsFor("raw", 5)).toBe(result.current.optionsFor("raw", 5));
  });

  it("sends the payment source and uploads the bukti nota after the purchase is saved", async () => {
    api.uploadPurchaseAttachments.mockResolvedValue({ data: { data: [] } });
    const onSaved = vi.fn();
    const result = await fillAndSubmit(onSaved);

    const payload = api.savePurchase.mock.calls[0][0];
    expect(payload).toMatchObject({ suplierId: 1, paymentSourceId: 1, note: "nota pasar" });
    expect(payload).not.toHaveProperty("paymentMethod");
    expect(payload.requestId).toMatch(/^[a-f0-9]{32}$/);
    expect(api.uploadPurchaseAttachments).toHaveBeenCalledWith({
      purchaseId: 44,
      files: [expect.objectContaining({ name: "nota.jpg" })],
    });
    expect(onSaved).toHaveBeenCalled();
    expect(result.current.receipts).toEqual([]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:nota.jpg");
  });

  it("keeps the saved purchase when the bukti upload fails", async () => {
    api.uploadPurchaseAttachments.mockRejectedValue(new Error("offline"));
    const onSaved = vi.fn();
    await fillAndSubmit(onSaved);
    expect(api.savePurchase).toHaveBeenCalledTimes(1);
    expect(onSaved).toHaveBeenCalled();
  });
});

describe("Ambil Foto", () => {
  const track = { stop: vi.fn() };
  const getUserMedia = vi.fn();
  const setCamera = ({ secure = true, mediaDevices = { getUserMedia } } = {}) => {
    Object.defineProperty(window, "isSecureContext", { value: secure, configurable: true });
    Object.defineProperty(navigator, "mediaDevices", { value: mediaDevices, configurable: true });
  };
  const renderPicker = () => {
    const onAdd = vi.fn();
    render(<ReceiptPicker receipts={[]} onAdd={onAdd} onRemove={vi.fn()} max={5} />);
    return onAdd;
  };

  beforeEach(() => {
    track.stop = vi.fn();
    getUserMedia.mockResolvedValue({ getTracks: () => [track] });
    receiptImages.supportsNativeCapture.mockReturnValue(false);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() });
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
      done(new Blob(["jpeg"], { type: "image/jpeg" }))
    );
    URL.createObjectURL = vi.fn(() => "blob:jepretan");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => {
    delete window.isSecureContext;
    delete navigator.mediaDevices;
  });

  it("opens the webcam on a computer and adds the photo taken", async () => {
    setCamera();
    const onAdd = renderPicker();
    fireEvent.click(screen.getByRole("button", { name: "Ambil Foto" }));

    const dialog = screen.getByRole("dialog", { name: "Ambil Foto Bukti Nota" });
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { ideal: "environment" } }) })
    );
    const shutter = within(dialog).getByRole("button", { name: "Jepret" });
    await waitFor(() => expect(shutter).toBeEnabled());
    fireEvent.click(shutter);
    expect(within(dialog).getByAltText("Hasil foto bukti nota")).toHaveAttribute("src", "blob:jepretan");

    fireEvent.click(within(dialog).getByRole("button", { name: "Ulangi" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Jepret" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Pakai Foto" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    const [[[file]]] = onAdd.mock.calls;
    expect(file).toBeInstanceOf(File);
    expect(file.type).toBe("image/jpeg");
    expect(file.name).toMatch(/^bukti-nota-\d+\.jpg$/);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(track.stop).toHaveBeenCalled();
  });

  it("explains a refused camera permission and closes with Escape", async () => {
    setCamera();
    getUserMedia.mockRejectedValue(Object.assign(new Error("denied"), { name: "NotAllowedError" }));
    renderPicker();
    fireEvent.click(screen.getByRole("button", { name: "Ambil Foto" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Izin kamera ditolak");
    expect(screen.getByRole("button", { name: "Jepret" })).toBeDisabled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("uses the camera app of phones and tablets", () => {
    setCamera();
    receiptImages.supportsNativeCapture.mockReturnValue(true);
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    renderPicker();
    fireEvent.click(screen.getByRole("button", { name: "Ambil Foto" }));

    expect(click.mock.contexts[0]).toBe(screen.getByLabelText("Ambil foto bukti nota"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it("falls back to the file chooser when the page cannot use a webcam", () => {
    setCamera({ secure: false });
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => {});
    renderPicker();
    fireEvent.click(screen.getByRole("button", { name: "Ambil Foto" }));

    expect(click).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("belanja lainnya in the same form", () => {
  const supplyItems = [{ id: 31, name: "Gas LPG", category: "Perlengkapan", unit: "tabung" }];
  const supplyGroups = [
    {
      stockItemId: 31,
      itemName: "Gas LPG",
      category: "Perlengkapan",
      stock: 3,
      stockUnit: "tabung",
      averageCost: 22000,
      stockValue: 66000,
      purchaseCount: 1,
      histories: [history(81, { purchaseId: 21, itemName: "Gas LPG", paymentMethod: "Kasir (Tunai)", quantity: 3, unit: "tabung", unitPrice: 22000, total: 66000, stockQuantity: 3, stockUnit: "tabung", stockAverageCost: 22000, stockValueAfter: 66000 })],
      logs: [],
    },
  ];
  const renderBoth = () =>
    renderWithProviders(<ShoppingManagement stockItems={stockItems} supplyItems={supplyItems} isAdmin />);
  // Select2 also labels its own widget, so pick the native <select>.
  const selectByLabel = (container, label) =>
    within(container).getAllByLabelText(label).find((element) => element.tagName === "SELECT");
  const optionTexts = (select) => Array.from(select.options, (option) => option.text).filter(Boolean);

  beforeEach(() => {
    api.getShoppingSuppliers.mockResolvedValue({ data: { data: [{ id: 1, name: "Pasar Uji" }] } });
    api.getPurchases.mockResolvedValue({ data: { data: { purchases: [], itemGroups, groupTotal: 1, total: 1 } } });
    api.getSupplyPurchases.mockResolvedValue({ data: { data: { itemGroups: supplyGroups, groupTotal: 1, totalSpending: 46000, page: 1 } } });
    api.getPaymentSources.mockResolvedValue({ data: { data: sources } });
    receiptImages.compressReceiptImage.mockImplementation(async (file) => file);
    URL.createObjectURL = vi.fn((file) => `blob:${file.name}`);
    URL.revokeObjectURL = vi.fn();
  });

  // Picks an option of a Select2 as a click on it would.
  const pick = (select, option) =>
    act(() => {
      $(select).val(option.id).trigger($.Event("select2:select", { params: { data: option } }));
    });

  it("picks the Kategori of each line first: Bahan Baku with merk, the others without", async () => {
    renderBoth();
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    expect(within(form).queryByText("Jenis Belanja")).toBeNull();
    const category = () => selectByLabel(form, "Kategori barang 1");
    expect(category()).toHaveValue("Bahan Baku");
    expect(optionTexts(category())).toEqual(["Bahan Baku", "Peralatan", "Perlengkapan", "Promosi", "Operasional"]);
    const item = selectByLabel(form, "Pilih bahan baku");
    expect(category().compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(optionTexts(item)).toEqual(["Gula"]);
    expect(form.querySelector('select[aria-label="Merk barang 1"]')).not.toBeNull();
    fireEvent.change(within(form).getByLabelText("Gramasi"), { target: { value: "5" } });
    fireEvent.change(within(form).getByLabelText("Harga Total"), { target: { value: "20000" } });

    pick(category(), { id: "Perlengkapan", text: "Perlengkapan" });
    await waitFor(() => expect(category()).toHaveValue("Perlengkapan"));
    expect(optionTexts(selectByLabel(form, "Cari atau buat barang"))).toEqual(["Gas LPG"]);
    // Barang Lainnya carry no merk, and are counted per piece: no Satuan.
    expect(form.querySelector('select[aria-label="Merk barang 1"]')).toBeNull();
    expect(within(form).queryByText("Merk (opsional)")).toBeNull();
    expect(within(form).queryAllByLabelText("Satuan")).toHaveLength(0);
    // A gramasi is no Qty, so it starts over; the harga stays.
    expect(within(form).getByLabelText("Qty")).toHaveValue("");
    expect(within(form).getByLabelText("Harga Total")).toHaveValue("20.000");

    // Each kategori lists its own barang.
    pick(category(), { id: "Promosi", text: "Promosi" });
    await waitFor(() => expect(category()).toHaveValue("Promosi"));
    expect(optionTexts(selectByLabel(form, "Cari atau buat barang"))).toEqual([]);

    // A new line starts with the kategori of the one above; with bahan baku and
    // barang Lainnya together, the form says it becomes two nota.
    fireEvent.click(within(form).getByRole("button", { name: "+ Tambah Barang" }));
    const second = selectByLabel(form, "Kategori barang 2");
    expect(second).toHaveValue("Promosi");
    expect(within(form).queryByTestId("nota-parts")).toBeNull();
    pick(second, { id: "Bahan Baku", text: "Bahan Baku" });
    expect(await within(form).findByTestId("nota-parts")).toHaveTextContent(
      "Disimpan sebagai 2 nota: Bahan Baku Rp 0 dan Lainnya Rp 20.000. Ongkir, diskon, dan PPN dibagi sesuai nilai barangnya."
    );
    expect(form.querySelector('select[aria-label="Merk barang 2"]')).not.toBeNull();
  });

  it("sums the Qty and Jumlah of every purchase of a barang lainnya, dated by the latest", async () => {
    api.getSupplyPurchases.mockResolvedValue({
      data: {
        data: {
          itemGroups: [
            {
              stockItemId: 40,
              itemName: "Token Listrik",
              category: "Operasional",
              stock: null,
              stockUnit: "pcs",
              purchaseCount: 2,
              histories: [
                history(96, { purchaseId: 96, purchaseDate: "2026-10-22", itemName: "Token Listrik", supplierName: "Listrik", paymentMethod: "Rekening Penjualan", quantity: 1, unit: "pcs", total: 1004000, stockQuantity: 1, stockUnit: "pcs" }),
                history(70, { purchaseId: 70, purchaseDate: "2026-09-20", itemName: "Token Listrik", supplierName: "Listrik", paymentMethod: "Niskala", quantity: 1, unit: "pcs", total: 1002000, stockQuantity: 1, stockUnit: "pcs" }),
              ],
              logs: [],
            },
          ],
          groupTotal: 1,
          totalSpending: 2006000,
          page: 1,
        },
      },
    });
    renderBoth();
    fireEvent.click(within(screen.getByRole("group", { name: "Riwayat jenis belanja" })).getByRole("button", { name: "Operasional" }));
    fireEvent.click(within(screen.getByRole("group", { name: "Tampilan riwayat" })).getByRole("button", { name: "Per Item" }));

    const row = (await screen.findByText("Token Listrik")).closest("tr");
    expect(row.cells[1]).toHaveTextContent("22 Oktober 2026#96 - Rekening Penjualan");
    expect(row.cells[2]).toHaveTextContent(/^Listrik$/);
    expect(row.cells[4]).toHaveTextContent(/^2$/);
    expect(row.cells[7]).toHaveTextContent(/^Rp 2\.006\.000$/);
    // The rows add up to the TOTAL PENGELUARAN.
    expect(screen.getByTestId("total-spending")).toHaveTextContent("Rp 2.006.000");
  });

  it("shows the nota of barang lainnya per kategori next to bahan baku", async () => {
    renderBoth();
    const kinds = screen.getByRole("group", { name: "Riwayat jenis belanja" });
    expect(within(kinds).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "Semua",
      "Bahan Baku",
      "Peralatan",
      "Perlengkapan",
      "Promosi",
      "Operasional",
    ]);
    fireEvent.click(within(kinds).getByRole("button", { name: "Perlengkapan" }));
    expect(within(kinds).getByRole("button", { name: "Perlengkapan" })).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("Belum ada belanja perlengkapan tersimpan.")).toBeInTheDocument();
    expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Perlengkapan", ...thisMonth });
    expect(api.getSupplyPurchases).not.toHaveBeenCalled();

    // Barang Lainnya have the same Per Item view, without units.
    const views = screen.getByRole("group", { name: "Tampilan riwayat" });
    expect(within(views).getAllByRole("button").map((button) => button.textContent)).toEqual(["Per Struk", "Per Item"]);
    fireEvent.click(within(views).getByRole("button", { name: "Per Item" }));
    const row = (await screen.findByText("Gas LPG")).closest("tr");
    expect(api.getSupplyPurchases).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Perlengkapan", ...thisMonth });
    expect(row).toHaveTextContent("#21 - Kasir (Tunai)");
    expect(row).not.toHaveTextContent("tabung");
    expect(screen.getByRole("columnheader", { name: "Qty" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Harga Rata-rata Setelah" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "COGS Setelah" })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Harga per Barang" })).not.toBeInTheDocument();
    expect(screen.getByTestId("total-spending")).toHaveTextContent("Rp 46.000");
    // Perlengkapan are spent, not kept: no Masuk Stok or harga rata-rata.
    expect(row.cells[5]).toHaveTextContent(/^-$/);
    expect(row.cells[6]).toHaveTextContent(/^-$/);
    fireEvent.click(row);
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Jumlah Dibeli3");
    expect(dialog).toHaveTextContent("Total BelanjaRp 66.000");
    expect(dialog).not.toHaveTextContent("Nilai Asset");
    expect(dialog).not.toHaveTextContent("Harga Rata-rata");
    expect(within(dialog).queryByRole("columnheader", { name: "Masuk Stok" })).not.toBeInTheDocument();
  });

  it("shows on Semua a belanja of bahan baku and barang lainnya as one struk, each barang with its kategori in its own column", async () => {
    const rawPart = postedNota(24, {
      belanjaKey: "k".repeat(32),
      supplierName: "Toko Campur",
      note: "",
      subtotal: 76000,
      shippingCost: 2000,
      discountType: "amount",
      discountValue: 0,
      discountAmount: 0,
      taxPercent: 0,
      taxAmount: 0,
      total: 78000,
      items: [{ id: 71, stockItemId: 5, itemName: "Gula", quantity: 2000, unit: "gr", unitPrice: 38, total: 76000, costTotal: 78000, stockQuantity: 2000, stockUnit: "gr", stockAverageCost: 39, stockValueAfter: 78000 }],
      attachments: [{ id: 3, name: "nota.jpg" }],
    });
    const supplyPart = postedNota(25, {
      kind: "supply",
      belanjaKey: "k".repeat(32),
      supplierName: "Toko Campur",
      note: "",
      subtotal: 10000,
      shippingCost: 1000,
      discountType: "amount",
      discountValue: 0,
      discountAmount: 0,
      taxPercent: 0,
      taxAmount: 0,
      total: 11000,
      items: [{ id: 91, supplyItemId: 31, itemName: "Gas LPG", category: "Perlengkapan", quantity: 2, unit: "pcs", unitPrice: 5000, total: 10000 }],
      attachments: [{ id: 4, name: "nota.jpg" }],
    });
    api.getBelanjaNotas.mockResolvedValue({
      data: { data: { struks: [{ key: "k".repeat(32), date: "2026-09-15", supplierName: "Toko Campur", paymentMethod: "Kasir (Tunai)", total: 89000, parts: [rawPart, supplyPart] }], total: 1, totalSpending: 89000, page: 1 } },
    });
    renderBoth();
    const kinds = screen.getByRole("group", { name: "Riwayat jenis belanja" });
    expect(within(kinds).getByRole("button", { name: "Semua" })).toHaveAttribute("aria-pressed", "true");
    // Semua is Per Struk only.
    expect(within(screen.getByRole("group", { name: "Tampilan riwayat" })).getAllByRole("button").map((button) => button.textContent)).toEqual(["Per Struk"]);

    const struk = await screen.findByRole("rowgroup", { name: "Nota #24 & #25 Toko Campur" });
    expect(api.getBelanjaNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...thisMonth });
    expect(api.getPurchaseNotas).not.toHaveBeenCalled();
    const lines = within(struk).getAllByRole("row").map((row) => Array.from(row.cells, (cell) => cell.textContent));
    expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Barang", "Kategori", "Sumber Pembayaran", "Gramasi", "Harga Satuan", "Jumlah", "Aksi",
    ]);
    expect(lines[1]).toEqual(["Gula", "Bahan Baku", "Kasir (Tunai)", "2.000 gr", "Rp 38", "Rp 76.000", "UbahHapus"]);
    expect(lines[2]).toEqual(["Gas LPG", "Perlengkapan", "2", "Rp 5.000", "Rp 10.000"]);
    // Every row fills the 7 columns: the merged cells beside a row (sumber
    // pembayaran, Aksi) count too.
    const [head, gula, gas, ongkir, total] = within(struk).getAllByRole("row");
    const spanOf = (row) => Array.from(row.cells).reduce((sum, cell) => sum + cell.colSpan, 0);
    expect([head, gula, gas, ongkir, total].map(spanOf)).toEqual([7, 7, 5, 5, 6]);
    // One ongkir and one total for the whole belanja.
    expect(lines[3]).toEqual(["Ongkir", "1", "Rp 3.000", "Rp 3.000"]);
    expect(lines[4]).toEqual(["Total", "Rp 89.000"]);
    expect(within(struk).getByRole("button", { name: "Bukti (1)" })).toBeInTheDocument();
    expect(document.querySelector("tfoot")).toHaveTextContent("TOTAL PENGELUARAN1 struk");
    expect(spanOf(document.querySelector("tfoot tr"))).toBe(7);

    // Ubah moves its barang lainnya to another kategori; bahan baku keep theirs.
    api.updatePostedNota.mockResolvedValue({ data: { success: true } });
    fireEvent.click(within(struk).getByRole("button", { name: "Ubah nota #24 & #25" }));
    const editForm = screen.getByRole("dialog", { name: "Ubah Nota #24 & #25" });
    expect(within(within(editForm).getByRole("group", { name: "Kategori" })).getAllByRole("listitem").map((line) => line.firstChild.textContent)).toEqual(["Gas LPG", "Gula"]);
    expect(within(editForm).getByText("Gula").parentElement).toHaveTextContent("GulaBahan Baku");
    expect(within(editForm).queryByLabelText("Kategori Gula")).not.toBeInTheDocument();
    const gasCategory = within(editForm).getByLabelText("Kategori Gas LPG");
    expect(gasCategory).toHaveValue("Perlengkapan");
    expect(Array.from(gasCategory.options, (option) => option.value)).toEqual(["Peralatan", "Perlengkapan", "Promosi", "Operasional"]);
    expect(within(editForm).getByRole("button", { name: "Simpan" })).toBeDisabled();
    fireEvent.change(gasCategory, { target: { value: "Operasional" } });
    expect(within(editForm).getByText("Barang yang sama di nota lain ikut berubah.")).toBeInTheDocument();
    fireEvent.click(within(editForm).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePostedNota.mock.calls[0][0]).toEqual({ kind: "raw", id: 24, categories: [{ id: 91, category: "Operasional" }] })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // On Semua, Hapus takes the whole struk: both its nota.
    api.deletePostedNota.mockResolvedValue({ data: { success: true } });
    fireEvent.click(within(struk).getByRole("button", { name: "Hapus nota #24 & #25" }));
    const question = screen.getByRole("dialog", { name: "Hapus Nota #24 & #25?" });
    expect(question).toHaveTextContent("Rp 89.000");
    fireEvent.click(within(question).getByRole("button", { name: "Hapus" }));
    await waitFor(() => expect(api.deletePostedNota.mock.calls[0][0]).toEqual({ kind: "raw", id: 24, wholeStruk: true }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    // A line opens the Detail Struk of its own nota.
    fireEvent.click(within(struk).getByRole("button", { name: "Gas LPG" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Nota #25");
    expect(dialog).toHaveTextContent("Gas LPG");
    expect(dialog).not.toHaveTextContent("Gula");
  });

  it("Ubah in a kategori's own tab offers each barang once, and sends only the kategori that changed", async () => {
    api.updatePostedNota.mockResolvedValue({ data: { success: true } });
    // Pisau is on two lines, and its kategori is the barang's own; Spanduk is a
    // line kept as a record, without a barang.
    api.getSupplyPurchaseNotas.mockResolvedValue({
      data: { data: { notas: [postedNota(31, {
        kind: "supply",
        supplierName: "Toko Campur",
        items: [
          { id: 81, supplyItemId: null, itemName: "Spanduk", category: "Promosi", quantity: 1, unit: "pcs", unitPrice: 50000, total: 50000 },
          { id: 82, supplyItemId: 42, itemName: "Pisau", category: "Peralatan", quantity: 2, unit: "pcs", unitPrice: 15000, total: 30000 },
          { id: 83, supplyItemId: 42, itemName: "Pisau", category: "Peralatan", quantity: 1, unit: "pcs", unitPrice: 14000, total: 14000 },
        ],
      })], total: 1, page: 1 } },
    });
    renderBoth();
    fireEvent.click(within(screen.getByRole("group", { name: "Riwayat jenis belanja" })).getByRole("button", { name: "Promosi" }));
    const nota = await screen.findByRole("rowgroup", { name: "Nota #31 Toko Campur" });
    fireEvent.click(within(nota).getByRole("button", { name: "Ubah nota #31" }));

    const dialog = screen.getByRole("dialog", { name: "Ubah Nota #31" });
    expect(within(dialog).getAllByLabelText(/^Kategori /).map((select) => [select.getAttribute("aria-label"), select.value])).toEqual([
      ["Kategori Spanduk", "Promosi"],
      ["Kategori Pisau", "Peralatan"],
    ]);
    expect(dialog).not.toHaveTextContent("Bahan Baku");
    const choose = (name, value) => fireEvent.change(within(dialog).getByLabelText(`Kategori ${name}`), { target: { value } });
    choose("Spanduk", "Operasional");
    expect(dialog).not.toHaveTextContent("Barang yang sama di nota lain ikut berubah.");
    // Back to what it was is no change.
    choose("Spanduk", "Promosi");
    expect(within(dialog).getByRole("button", { name: "Simpan" })).toBeDisabled();
    choose("Spanduk", "Operasional");
    choose("Pisau", "Perlengkapan");
    expect(dialog).toHaveTextContent("Barang yang sama di nota lain ikut berubah.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Simpan" }));
    await waitFor(() =>
      expect(api.updatePostedNota.mock.calls[0][0]).toEqual({
        kind: "supply",
        id: 31,
        categories: [{ id: 81, category: "Operasional" }, { id: 82, category: "Perlengkapan" }],
      })
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("shows a nota of barang lainnya under each kategori it holds, without units", async () => {
    const mixed = postedNota(31, {
      kind: "supply",
      supplierName: "Toko Campur",
      subtotal: 80000,
      shippingCost: 0,
      discountType: "amount",
      discountValue: 0,
      discountAmount: 0,
      taxPercent: 0,
      taxAmount: 0,
      total: 80000,
      items: [
        { id: 81, supplyItemId: 41, itemName: "Spanduk", category: "Promosi", quantity: 1, unit: "pcs", unitPrice: 50000, total: 50000, costTotal: 50000, stockQuantity: 1, stockUnit: "pcs" },
        { id: 82, supplyItemId: 42, itemName: "Pisau", category: "Peralatan", quantity: 2, unit: "pcs", unitPrice: 15000, total: 30000, costTotal: 30000, stockQuantity: 2, stockUnit: "pcs" },
      ],
    });
    api.getSupplyPurchaseNotas.mockImplementation(async ({ category }) => ({
      data: { data: { notas: ["Promosi", "Peralatan"].includes(category) ? [mixed] : [], total: 1, page: 1 } },
    }));
    renderBoth();
    const kinds = screen.getByRole("group", { name: "Riwayat jenis belanja" });
    fireEvent.click(within(kinds).getByRole("button", { name: "Promosi" }));

    const row = await screen.findByRole("rowgroup", { name: "Nota #31 Toko Campur" });
    expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Promosi", ...thisMonth });
    expect(within(row).getByText("Pisau").closest("tr")).toHaveTextContent("Pisau2Rp 15.000Rp 30.000");
    expect(row).not.toHaveTextContent("pcs");
    expect(within(screen.getByRole("table")).getByRole("columnheader", { name: "Qty" })).toBeInTheDocument();
    // The tab names the kategori: only Semua has the column.
    expect(within(screen.getByRole("table")).queryByRole("columnheader", { name: "Kategori" })).not.toBeInTheDocument();

    // A line opens that barang's detail with its Harga Rata-rata, without units.
    const pisauGroup = {
      ...supplyGroups[0],
      stockItemId: 42,
      itemName: "Pisau",
      category: "Peralatan",
      stock: 2,
      stockUnit: "pcs",
      averageCost: 15000,
      stockValue: 30000,
      histories: [history(82, { purchaseId: 31, itemName: "Pisau", supplierName: "Toko Campur", paymentMethod: "Kasir (Tunai)", quantity: 2, unit: "pcs", unitPrice: 15000, total: 30000, stockQuantity: 2, stockUnit: "pcs", stockAverageCost: 15000, stockValueAfter: 30000 })],
    };
    api.getSupplyPurchases.mockImplementation(async ({ itemId }) => ({
      data: { data: { itemGroups: itemId === 42 ? [pisauGroup] : supplyGroups, groupTotal: 1, page: 1 } },
    }));
    fireEvent.click(within(row).getByText("Pisau").closest("tr"));
    const struk = screen.getByRole("dialog", { name: "Detail Struk #31 Toko Campur" });
    // Barang Lainnya are counted per piece: no units.
    expect(within(struk).getByText("Pisau").closest("li")).toHaveTextContent("PisauRp 30.0002 × Rp 15.000Riwayat");
    fireEvent.click(within(struk).getByRole("button", { name: "Riwayat Pisau" }));
    const dialog = await screen.findByRole("dialog", { name: "Pisau" });
    expect(api.getSupplyPurchases).toHaveBeenLastCalledWith({ itemId: 42, page: 1 });
    expect(within(dialog).getByRole("heading", { name: "Pisau" })).toBeInTheDocument();
    expect(dialog).toHaveTextContent("1 history pembelian · Peralatan");
    // Barang Lainnya never reach HPP: the average purchase price, not a COGS.
    expect(dialog).toHaveTextContent("Harga Rata-rata SekarangRp 15.000");
    // Peralatan stay an asset.
    expect(dialog).toHaveTextContent("Nilai Asset");
    expect(within(dialog).getByRole("columnheader", { name: "Harga Rata-rata Setelah" })).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("COGS");
    expect(within(dialog).getByRole("columnheader", { name: "Harga per Barang" })).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent("pcs");
    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));

    fireEvent.click(within(kinds).getByRole("button", { name: "Operasional" }));
    expect(await screen.findByText("Belum ada belanja operasional tersimpan.")).toBeInTheDocument();
    expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Operasional", ...thisMonth });
  });

  it("lays a nota out like the paper one: barang, ongkir, and the total under Jumlah", async () => {
    const line = (id, itemName, quantity, unitPrice) => ({
      id,
      supplyItemId: id,
      itemName,
      category: "Perlengkapan",
      quantity,
      unit: "pcs",
      unitPrice,
      total: quantity * unitPrice,
      costTotal: quantity * unitPrice,
      stockQuantity: quantity,
      stockUnit: "pcs",
      stockAverageCost: unitPrice,
      stockValueAfter: quantity * unitPrice,
    });
    const shopee = postedNota(40, {
      kind: "supply",
      supplierName: "Shopee",
      paymentMethod: "Niskala",
      subtotal: 390000,
      shippingCost: 336,
      discountType: "amount",
      discountValue: 0,
      discountAmount: 0,
      taxPercent: 0,
      taxAmount: 0,
      total: 390336,
      items: [
        line(91, "Spork (Sendok + Garpu) dengan Plastik Pembungkus untuk Makanan", 500, 275),
        line(92, "Cutlery Set untuk Catering (Sendok, Garpu Tisu, tusuk Gigi)", 500, 505),
      ],
    });
    api.getSupplyPurchaseNotas.mockResolvedValue({ data: { data: { notas: [shopee], total: 1, totalSpending: 390336, page: 1 } } });
    renderBoth();
    fireEvent.click(within(screen.getByRole("group", { name: "Riwayat jenis belanja" })).getByRole("button", { name: "Perlengkapan" }));

    const nota = await screen.findByRole("rowgroup", { name: "Nota #40 Shopee" });
    const rows = within(nota)
      .getAllByRole("row")
      .map((row) => Array.from(row.cells, (cell) => cell.textContent));
    expect(rows).toEqual([
      ["Shopee15 September 2026 · Nota #40 · Dibuat Kasir Uji · Diposting Admin UjiCatatan: Belanja mingguan+ Bukti"],
      ["Spork (Sendok + Garpu) dengan Plastik Pembungkus untuk Makanan", "Niskala", "500", "Rp 275", "Rp 137.500", "UbahHapus"],
      ["Cutlery Set untuk Catering (Sendok, Garpu Tisu, tusuk Gigi)", "500", "Rp 505", "Rp 252.500"],
      ["Ongkir", "1", "Rp 336", "Rp 336"],
      ["Total", "Rp 390.336"],
    ]);
    expect(screen.getByTestId("total-spending")).toHaveTextContent("Rp 390.336");
  });

  it("opens the tab of what was just posted", () => {
    expect(historyTabOf("supply", "Promosi").key).toBe("supply:Promosi");
    expect(historyTabOf("supply", "").key).toBe("supply:Peralatan");
    expect(historyTabOf("raw", "").key).toBe("raw");
  });

  describe("submit", () => {
    const wrapper = hookWrapper;

    const renderForm = (props = {}) =>
      renderHook(
        () =>
          usePurchaseForm({
            suppliers: [{ id: 1, name: "Pasar Uji" }],
            stockItems,
            supplyItems,
            paymentSources: sources,
            onSaved: vi.fn(),
            ...props,
          }),
        { wrapper }
      ).result;
    // Gula Rp 20.000 (bahan baku) and Gas LPG Rp 10.000 (Perlengkapan) on one nota.
    const fillMixed = (result) => {
      act(() => {
        result.current.setForm((current) => ({ ...current, suplierId: 1, shippingCost: "3000", discountValue: "600" }));
        result.current.updateRow(result.current.rows[0].key, { stockItemId: 5, quantity: "2", unit: "gr", unitPrice: "20000" });
        result.current.addRow();
      });
      act(() => result.current.changeCategory(result.current.rows[1], "Perlengkapan"));
      act(() => result.current.updateRow(result.current.rows[1].key, { stockItemId: 31, quantity: "1", unitPrice: "10000" }));
    };

    it("saves bahan baku and barang lainnya together as two nota that share the footer and the bukti", async () => {
      api.savePurchase.mockResolvedValue({ data: { data: { id: 44 } } });
      api.uploadPurchaseAttachments.mockResolvedValue({ data: { data: [] } });
      api.saveSupplyPurchase.mockResolvedValue({ data: { data: { id: 21 } } });
      api.uploadSupplyPurchaseAttachments.mockResolvedValue({ data: { data: [] } });
      const onSaved = vi.fn();
      const result = renderForm({ onSaved });
      fillMixed(result);
      expect(result.current.totals).toEqual({ subtotal: 30000, discountAmount: 600, taxAmount: 0, shippingCost: 3000, total: 32400 });
      await act(() => result.current.addReceipts([photo("nota.jpg")]));
      await act(() => result.current.submit({ preventDefault() {} }));

      expect(api.saveSupplyPurchase.mock.calls[0][0]).toMatchObject({
        suplierId: 1, paymentSourceId: 1, status: "posted", shippingCost: 1000, discountType: "amount", discountValue: 200,
        items: [{ supplyItemId: 31, quantity: 1, total: 10000 }],
      });
      expect(api.savePurchase.mock.calls[0][0]).toMatchObject({
        suplierId: 1, paymentSourceId: 1, status: "posted", shippingCost: 2000, discountType: "amount", discountValue: 400,
        items: [{ stockItemId: 5, quantity: 2, unit: "gr", total: 20000 }],
      });
      // One belanja: both nota carry the same belanjaKey, so Semua shows one struk.
      const { belanjaKey } = api.saveSupplyPurchase.mock.calls[0][0];
      expect(belanjaKey).toMatch(/^[0-9a-f]{32}$/);
      expect(api.savePurchase.mock.calls[0][0].belanjaKey).toBe(belanjaKey);
      expect(api.uploadSupplyPurchaseAttachments.mock.calls[0][0]).toMatchObject({ purchaseId: 21 });
      expect(api.uploadPurchaseAttachments.mock.calls[0][0]).toMatchObject({ purchaseId: 44 });
      expect(onSaved).toHaveBeenCalledTimes(1);
      expect(onSaved).toHaveBeenCalledWith("raw", "posted", "");
      expect(result.current.rows).toHaveLength(1);
    });

    it("keeps only what is not saved yet when the second nota fails, and retries it once", async () => {
      api.saveSupplyPurchase.mockResolvedValue({ data: { data: { id: 21 } } });
      api.savePurchase.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: { data: { id: 44 } } });
      const onSaved = vi.fn();
      const result = renderForm({ onSaved });
      fillMixed(result);
      await act(() => result.current.submit({ preventDefault() {} }));
      expect(onSaved).not.toHaveBeenCalled();
      expect(await screen.findByText(/Barang Lainnya sudah tersimpan \(nota #21\), Bahan Baku belum:/)).toBeInTheDocument();
      expect(result.current.rows.map((row) => row.stockItemId)).toEqual([5]);
      expect(result.current.totals).toMatchObject({ subtotal: 20000, shippingCost: 2000, discountAmount: 400, total: 21600 });

      await act(() => result.current.submit({ preventDefault() {} }));
      expect(api.saveSupplyPurchase).toHaveBeenCalledTimes(1);
      // The same nota with the same requestId: the server cannot record it twice.
      expect(api.savePurchase.mock.calls[1][0]).toEqual(api.savePurchase.mock.calls[0][0]);
      // Still the belanja of the nota already saved.
      expect(api.savePurchase.mock.calls[1][0].belanjaKey).toBe(api.saveSupplyPurchase.mock.calls[0][0].belanjaKey);
      expect(onSaved).toHaveBeenCalledWith("raw", "posted", "");
    });

    it("sends the catatan of each barang with its own nota, and a draft brings it back", async () => {
      api.savePurchase.mockResolvedValue({ data: { data: { id: 44 } } });
      api.saveSupplyPurchase.mockResolvedValue({ data: { data: { id: 21 } } });
      const result = renderForm();
      fillMixed(result);
      act(() => {
        result.current.updateRow(result.current.rows[0].key, { note: "  untuk event  " });
        result.current.updateRow(result.current.rows[1].key, { note: "   " });
      });
      // Changing the kategori keeps the catatan typed.
      act(() => result.current.changeCategory(result.current.rows[1], "Promosi"));
      act(() => result.current.updateRow(result.current.rows[1].key, { stockItemId: 31, quantity: "1", unitPrice: "10000" }));
      expect(result.current.rows[0].note).toBe("  untuk event  ");
      await act(() => result.current.submit({ preventDefault() {} }));

      expect(api.savePurchase.mock.calls[0][0].items).toEqual([
        expect.objectContaining({ stockItemId: 5, note: "untuk event" }),
      ]);
      // A blank catatan is not sent.
      expect(api.saveSupplyPurchase.mock.calls[0][0].items[0]).not.toHaveProperty("note");

      act(() =>
        result.current.loadDraft({
          id: 9,
          kind: "raw",
          date: "2026-10-01",
          suplierId: 1,
          items: [
            { stockItemId: 5, quantity: 1, unit: "kg", total: 15000, note: "stok cadangan" },
            { stockItemId: 6, quantity: 1, unit: "kg", total: 50000 },
          ],
          attachments: [],
        })
      );
      expect(result.current.rows.map((row) => row.note)).toEqual(["stok cadangan", ""]);
    });

    it("saves nothing when the first nota is refused", async () => {
      api.saveSupplyPurchase.mockRejectedValue({ response: { data: { message: "Nama sudah dipakai." } } });
      const result = renderForm();
      fillMixed(result);
      await act(() => result.current.submit({ preventDefault() {} }));
      expect(api.savePurchase).not.toHaveBeenCalled();
      expect(result.current.rows).toHaveLength(2);
      expect(await screen.findByText("Nama sudah dipakai.")).toBeInTheDocument();
    });

    it("moves a line to the kategori a typed name already has, and a new name along with its line", () => {
      const result = renderForm();
      act(() => result.current.changeCategory(result.current.rows[0], "Promosi"));
      let item;
      act(() => {
        item = result.current.createItem("gas lpg", "Promosi");
      });
      expect(item).toMatchObject({ id: 31, category: "Perlengkapan" });
      act(() => result.current.selectItem(result.current.rows[0], item));
      expect(result.current.rows[0]).toMatchObject({ category: "Perlengkapan", stockItemId: 31 });
      // A bahan baku typed as barang Lainnya is that bahan baku.
      act(() => {
        item = result.current.createItem("GULA", "Promosi");
      });
      expect(item).toMatchObject({ id: 5, category: "Bahan Baku" });

      act(() => {
        item = result.current.createItem("Banner Baru", "Perlengkapan");
      });
      act(() => result.current.selectItem(result.current.rows[0], item));
      act(() => result.current.changeCategory(result.current.rows[0], "Promosi"));
      expect(result.current.rows[0]).toMatchObject({ category: "Promosi", stockItemId: item.id });
      expect(result.current.itemOf(result.current.rows[0])).toMatchObject({ text: "Banner Baru", category: "Promosi" });
      expect(result.current.itemChoicesOf(result.current.rows[0]).map((option) => option.text)).toEqual(["Banner Baru"]);
      // Bahan Baku has none of them.
      act(() => result.current.changeCategory(result.current.rows[0], "Bahan Baku"));
      expect(result.current.rows[0].stockItemId).toBe("");
    });

    it("saves a new barang lainnya under its kategori and without unit", async () => {
      api.saveSupplyPurchase.mockResolvedValue({ data: { data: { id: 21, total: 194000 } } });
      api.uploadSupplyPurchaseAttachments.mockResolvedValue({ data: { data: [] } });
      const onSaved = vi.fn();
      const result = renderForm({ onSaved });
      act(() => result.current.changeCategory(result.current.rows[0], "Promosi"));
      let draft;
      act(() => {
        draft = result.current.createItem("Banner Baru", "Promosi");
      });
      act(() => {
        result.current.setForm((current) => ({ ...current, suplierId: 1 }));
        result.current.updateRow(result.current.rows[0].key, { stockItemId: draft.id, quantity: "1", unitPrice: "150000" });
        result.current.addRow();
      });
      act(() => {
        result.current.updateRow(result.current.rows[1].key, { stockItemId: 31, quantity: "2", unitPrice: "44000" });
      });

      await act(() => result.current.addReceipts([photo("nota-banner.jpg")]));
      await act(() => result.current.submit({ preventDefault() {} }));

      const payload = api.saveSupplyPurchase.mock.calls[0][0];
      expect(payload).toMatchObject({
        suplierId: 1,
        paymentSourceId: 1,
        items: [
          { itemName: "Banner Baru", category: "Promosi", quantity: 1, unitPrice: 150000 },
          { supplyItemId: 31, quantity: 2, unitPrice: 22000 },
        ],
      });
      // The server takes each item's own unit (pcs for a new one).
      payload.items.forEach((item) => expect(item).not.toHaveProperty("unit"));
      expect(payload).not.toHaveProperty("kind");
      expect(api.savePurchase).not.toHaveBeenCalled();
      expect(api.uploadSupplyPurchaseAttachments).toHaveBeenCalledWith({
        purchaseId: 21,
        files: [expect.objectContaining({ name: "nota-banner.jpg" })],
      });
      expect(onSaved).toHaveBeenCalledWith("supply", "posted", "Promosi");
      expect(result.current.rows).toEqual([expect.objectContaining({ category: "Bahan Baku", stockItemId: "" })]);
    });
  });
});

describe("ringkasan and draft nota", () => {
  const draft = {
    id: 5,
    kind: "raw",
    date: "2026-10-30",
    suplierId: 1,
    supplierName: "Pasar Uji",
    paymentSourceId: 1,
    note: "tunggu acc",
    shippingCost: 10000,
    discountType: "percent",
    discountValue: 10,
    taxPercent: 11,
    total: 0,
    createdBy: "Kasir Uji",
    createdAt: "2026-10-30 08:00:00",
    items: [{ id: 50, stockItemId: 5, itemName: "Gula", quantity: 2000, unit: "gr", unitPrice: 15, total: 30000 }],
    attachments: [{ id: 9, url: "/api/shopping/purchase-attachments/9", name: "nota.jpg" }],
  };

  beforeEach(() => {
    api.getShoppingSuppliers.mockResolvedValue({ data: { data: [{ id: 1, name: "Pasar Uji" }] } });
    api.getPurchases.mockResolvedValue({ data: { data: { purchases: [], itemGroups, groupTotal: 1, total: 1 } } });
    api.getPaymentSources.mockResolvedValue({ data: { data: sources } });
  });

  it("adds ongkir, diskon and PPN into the Grand Total that leaves the saldo", async () => {
    renderShopping(true);
    fireEvent.click(await screen.findByRole("button", { name: "Tambah Belanja" }));
    const form = screen.getByRole("dialog");
    fireEvent.change(within(form).getByLabelText("Harga Total"), { target: { value: "100000" } });
    const summary = within(form).getByRole("region", { name: "Ringkasan nota" });
    expect(summary).toHaveTextContent("SubtotalRp 100.000");
    // Catatan and Bukti Nota come last: after the Ringkasan, before the save buttons.
    const follows = (first, second) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    const note = within(form).getByLabelText("Catatan (opsional)");
    const camera = within(form).getByRole("button", { name: "Ambil Foto" });
    expect(follows(summary, note)).toBe(true);
    expect(follows(note, camera)).toBe(true);
    expect(follows(camera, within(form).getByRole("button", { name: "Simpan Draft" }))).toBe(true);

    fireEvent.change(within(summary).getByLabelText("Ongkos Kirim / Ekspedisi"), { target: { value: "15.000" } });
    expect(within(summary).getByLabelText("Ongkos Kirim / Ekspedisi")).toHaveValue("15.000");
    fireEvent.click(within(summary).getByRole("button", { name: "%" }));
    fireEvent.change(within(summary).getByLabelText("Diskon Nota"), { target: { value: "10" } });
    expect(summary).toHaveTextContent("-Rp 10.000");
    fireEvent.click(within(summary).getByLabelText("Supplier mengenakan PPN"));
    expect(within(summary).getByLabelText("PPN (%)")).toHaveValue("11");
    // 100.000 - 10.000 + 9.900 (11% of 90.000) + 15.000
    expect(within(summary).getByTestId("nota-grand-total")).toHaveTextContent("Rp 114.900");
    expect(within(form).getByTestId("payment-source-balance")).toHaveTextContent("setelah belanja -Rp 29.900");

    fireEvent.click(within(summary).getByRole("button", { name: "Rp" }));
    fireEvent.change(within(summary).getByLabelText("Diskon Nota"), { target: { value: "Rp 25.000" } });
    expect(within(summary).getByTestId("nota-grand-total")).toHaveTextContent("Rp 98.250");
  });

  it("saves a draft with its footer and a kasir cannot post", async () => {
    api.savePurchase.mockResolvedValue({ data: { data: { id: 7, total: 104500, status: "draft" } } });
    const onSaved = vi.fn();
    const { result } = renderHook(
      () => usePurchaseForm({ suppliers: [{ id: 1, name: "Pasar Uji" }], stockItems, paymentSources: sources, canPost: false, onSaved }),
      { wrapper: hookWrapper }
    );
    act(() => {
      result.current.setForm((current) => ({
        ...current,
        suplierId: 1,
        shippingCost: "5000",
        discountType: "amount",
        discountValue: "500",
        taxEnabled: true,
        taxPercent: "11",
      }));
      result.current.updateRow(result.current.rows[0].key, { stockItemId: 5, quantity: "2", unit: "gr", unitPrice: "90000" });
    });
    expect(result.current.totals).toEqual({ subtotal: 90000, discountAmount: 500, taxAmount: 9845, shippingCost: 5000, total: 104345 });

    await act(() => result.current.submit({ preventDefault() {} }));
    expect(api.savePurchase).not.toHaveBeenCalled();

    await act(() => result.current.saveDraft());
    expect(api.savePurchase.mock.calls[0][0]).toMatchObject({
      status: "draft",
      shippingCost: 5000,
      discountType: "amount",
      discountValue: 500,
      taxPercent: 11,
      items: [{ stockItemId: 5, quantity: 2, unit: "gr", unitPrice: 45000 }],
    });
    expect(api.savePurchase.mock.calls[0][0]).not.toHaveProperty("taxEnabled");
    // A belanja of one kind is one nota: no belanjaKey.
    expect(api.savePurchase.mock.calls[0][0]).not.toHaveProperty("belanjaKey");
    expect(onSaved).toHaveBeenCalledWith("raw", "draft", "");
  });

  it("lists draft nota and lets an admin open, post or delete one", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.getPurchaseDrafts.mockResolvedValue({ data: { data: [draft] } });
    api.updatePurchaseDraft.mockResolvedValue({ data: { data: { id: 5, total: 40970, status: "posted" } } });
    api.deletePurchaseDraft.mockResolvedValue({ data: { data: { id: 5 } } });
    renderShopping(true);

    const panel = await screen.findByRole("region", { name: "Draft nota" });
    expect(panel).toHaveTextContent("Draft Nota Menunggu Posting (1)");
    const row = within(panel).getByText("Pasar Uji").closest("tr");
    expect(row).toHaveTextContent("Gula");
    expect(row).toHaveTextContent("Kasir Uji");
    expect(within(row).getByRole("button", { name: "Bukti (1)" })).toBeInTheDocument();

    fireEvent.click(within(row).getByRole("button", { name: "Periksa & Posting" }));
    const form = screen.getByRole("dialog", { name: "Draft Nota #5" });
    expect(form).toHaveTextContent("1 bukti tersimpan");
    // Its saved bukti show in the form too, and count toward the limit.
    const saved = within(within(form).getByRole("list", { name: "Bukti nota tersimpan" })).getByAltText("Bukti tersimpan 1");
    expect(saved.getAttribute("src").endsWith("/api/shopping/purchase-attachments/9")).toBe(true);
    expect(form).toHaveTextContent("1 tersimpan + 0 baru, maksimal 10 foto per belanja.");
    expect(within(form).getByLabelText("Gramasi")).toHaveValue("2000");
    expect(within(form).getByLabelText("Harga Total")).toHaveValue("30.000");
    expect(within(form).getByLabelText("Ongkos Kirim / Ekspedisi")).toHaveValue("10.000");
    expect(within(form).getByLabelText("PPN (%)")).toHaveValue("11");
    // A draft stays the nota it is: no kategori Lainnya in a bahan baku draft.
    const categories = form.querySelector('select[aria-label="Kategori barang 1"]');
    expect(Array.from(categories.options, (option) => option.text).filter(Boolean)).toEqual(["Bahan Baku"]);
    // 30.000 - 3.000 + 2.970 + 10.000
    expect(within(form).getByTestId("nota-grand-total")).toHaveTextContent("Rp 39.970");

    fireEvent.click(within(form).getByRole("button", { name: "Simpan & Posting" }));
    await waitFor(() =>
      expect(api.updatePurchaseDraft.mock.calls[0][0]).toMatchObject({
        id: 5,
        status: "posted",
        suplierId: 1,
        paymentSourceId: 1,
        note: "tunggu acc",
        shippingCost: 10000,
        discountType: "percent",
        discountValue: 10,
        taxPercent: 11,
        items: [{ stockItemId: 5, quantity: 2000, unit: "gr", unitPrice: 15 }],
      })
    );
    expect(api.updatePurchaseDraft.mock.calls[0][0]).not.toHaveProperty("requestId");
    expect(api.savePurchase).not.toHaveBeenCalled();

    fireEvent.click(within(screen.getByRole("region", { name: "Draft nota" })).getByRole("button", { name: "Hapus" }));
    expect(window.confirm).toHaveBeenCalledWith("Hapus draft nota #5 dari Pasar Uji?");
    await waitFor(() => expect(api.deletePurchaseDraft.mock.calls[0][0]).toBe(5));
  });

  it("lets a kasir change a draft without posting it", async () => {
    api.getPurchaseDrafts.mockResolvedValue({ data: { data: [draft] } });
    renderShopping(false);
    const panel = await screen.findByRole("region", { name: "Draft nota" });
    expect(panel).toHaveTextContent("Admin akan memeriksa dan memposting.");
    fireEvent.click(within(panel).getByRole("button", { name: "Ubah" }));
    const form = screen.getByRole("dialog", { name: "Draft Nota #5" });
    expect(within(form).getByRole("button", { name: "Simpan Draft" })).toBeInTheDocument();
    expect(within(form).queryByRole("button", { name: "Simpan & Posting" })).not.toBeInTheDocument();

    // A saved bukti of the draft is deleted from the form.
    vi.spyOn(window, "confirm").mockReturnValue(true);
    api.deletePurchaseAttachment.mockResolvedValue({ data: { success: true } });
    fireEvent.click(within(form).getByRole("button", { name: "Hapus bukti tersimpan 1" }));
    expect(window.confirm).toHaveBeenCalledWith("Hapus bukti nota 1 dari draft #5?");
    await waitFor(() => expect(api.deletePurchaseAttachment.mock.calls[0][0]).toBe(9));
    await waitFor(() => expect(within(form).queryByRole("list", { name: "Bukti nota tersimpan" })).not.toBeInTheDocument());
    expect(form).toHaveTextContent("0 / 5 foto.");
  });
});

describe("period filter and export", () => {
  const notaPage = (notas, totalSpending) => ({ data: { data: { notas, total: notas.length, totalSpending, page: 1 } } });
  const kinds = () => screen.getByRole("group", { name: "Riwayat jenis belanja" });

  beforeEach(() => {
    api.getShoppingSuppliers.mockResolvedValue({ data: { data: [] } });
    api.getPaymentSources.mockResolvedValue({ data: { data: sources } });
  });

  it("narrows the history of every tab, Peralatan included, from Hari Ini to a Custom Date picked on the calendar", async () => {
    renderShopping();
    const select = await screen.findByLabelText("Periode");
    expect(select).toHaveValue("month");
    expect(Array.from(select.options, (option) => option.text)).toEqual([
      "Hari Ini",
      "Minggu Ini",
      "Bulan Ini",
      "Tahun Ini",
      "Semua Waktu",
      "Custom Date",
    ]);
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...thisMonth }));
    // Its days are under the select, without the name of the period again.
    expect(select).toHaveAccessibleDescription(rangeLabel(thisMonth));

    fireEvent.change(select, { target: { value: "today" } });
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...periodRange("today") }));
    fireEvent.change(select, { target: { value: "year" } });
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...periodRange("year") }));
    expect(select).toHaveAccessibleDescription(rangeLabel(periodRange("year")));
    fireEvent.change(select, { target: { value: "all" } });
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1 }));
    expect(select).not.toHaveAccessibleDescription();
    // Custom Date: the same calendar picker as the orders.
    fireEvent.change(select, { target: { value: "custom" } });
    fireEvent.click(screen.getByLabelText("Pilih rentang tanggal"));
    fireEvent.click(screen.getByRole("button", { name: "Today" }));
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...periodRange("today") }));
    // Two days picked on the calendar, then Apply.
    fireEvent.click(screen.getByLabelText("Pilih rentang tanggal"));
    const pickDay = (number) => {
      const button = Array.from(document.querySelectorAll(".rdrDay:not(.rdrDayPassive)")).find(
        (dayButton) => dayButton.textContent === String(number)
      );
      fireEvent.mouseDown(button);
      fireEvent.mouseUp(button);
    };
    pickDay(10);
    pickDay(12);
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    const picked = { from: thisMonth.from.replace(/-01$/, "-10"), to: thisMonth.from.replace(/-01$/, "-12") };
    await waitFor(() => expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, ...picked }));
    expect(screen.getByLabelText("Pilih rentang tanggal").value).toMatch(/10, \d{4} - .*12, \d{4}/);

    // Peralatan follow the period like the other tabs.
    fireEvent.click(within(kinds()).getByRole("button", { name: "Peralatan" }));
    await waitFor(() =>
      expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Peralatan", ...picked })
    );
    expect(screen.getByLabelText("Periode")).toBeEnabled();
    expect(screen.getByLabelText("Pilih rentang tanggal").value).toMatch(/10, \d{4} - .*12, \d{4}/);
    // The picker shows the days, so there is no second text of them.
    expect(screen.getByLabelText("Periode")).not.toHaveAccessibleDescription();
    expect(screen.queryByText(/Seumur hidup \(aset\)/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Periode"), { target: { value: "year" } });
    await waitFor(() =>
      expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Peralatan", ...periodRange("year") })
    );
    fireEvent.change(screen.getByLabelText("Periode"), { target: { value: "custom" } });
    await waitFor(() =>
      expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Peralatan", ...picked })
    );
    fireEvent.click(within(kinds()).getByRole("button", { name: "Promosi" }));
    await waitFor(() =>
      expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Promosi", ...picked })
    );
    expect(screen.getByLabelText("Periode")).toBeEnabled();
    // Reset clears the custom range: no limits.
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(api.getSupplyPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, category: "Promosi" }));
  });

  it("shows the summary cards of the period like Rekap (new), Peralatan as an asset and no lifetime Valuasi Aset", async () => {
    // Rekap shows a period as 01/10/2026 - 31/10/2026.
    const rekapLabel = ({ from, to }) => `${from.split("-").reverse().join("/")} - ${to.split("-").reverse().join("/")}`;
    api.getShoppingSummary.mockResolvedValue({
      data: {
        data: {
          bahanBaku: { total: 30227346, notas: 205 },
          peralatan: { total: 41127038, notas: 32 },
          perlengkapan: { total: 866110, notas: 12 },
          promosi: { total: 611020, notas: 6 },
          lainLain: { total: 18585781, notas: 49 },
          asetPeralatan: { value: 41127038, items: 75 },
        },
      },
    });
    renderShopping();
    const cards = await screen.findByRole("region", { name: "Ringkasan belanja" });
    const card = (title) => within(cards).getByRole("group", { name: title });
    // Title, the period on its own line, amount, detail.
    const lines = (title) => Array.from(card(title).querySelectorAll("p"), (line) => line.textContent);
    await waitFor(() => expect(card("Serapan Bahan Baku")).toHaveTextContent("Rp 30.227.346"));
    expect(api.getShoppingSummary).toHaveBeenLastCalledWith(thisMonth);
    expect(lines("Serapan Bahan Baku")).toEqual(["Serapan Bahan Baku", rekapLabel(thisMonth), "Rp 30.227.346", "205 nota"]);
    expect(card("Serapan Bahan Baku")).toHaveStyle({ backgroundColor: "#025cca" });
    // 1 card in view on phones, 2 on tablets (md), 4 on desktops (lg); a fixed basis so long titles wrap.
    for (const group of within(cards).getAllByRole("group")) {
      expect(group.className.split(" ")).toEqual(
        expect.arrayContaining(["basis-full", "shrink-0", "grow-0", "md:basis-[calc((100%-1rem)/2)]", "lg:basis-[calc((100%-3rem)/4)]"])
      );
      expect(group.className).not.toMatch(/min-w-full|sm:/);
    }
    expect(within(cards).getAllByRole("group").map((group) => group.getAttribute("aria-label"))).toEqual([
      "Total Pengeluaran",
      "Serapan Bahan Baku",
      "Biaya Overhead Operasional",
      "Pengeluaran Perlengkapan (Habis Pakai)",
      "Pengeluaran Peralatan (Asset)",
      "Serapan Budget Promosi",
    ]);
    // Every kind added up; the lifetime asset value is not part of it.
    expect(lines("Total Pengeluaran")).toEqual(["Total Pengeluaran", rekapLabel(thisMonth), "Rp 91.417.295", "Semua kategori"]);
    expect(card("Serapan Bahan Baku")).toHaveTextContent("Rp 30.227.346205 nota");
    expect(lines("Pengeluaran Peralatan (Asset)")).toEqual(["Pengeluaran Peralatan (Asset)", rekapLabel(thisMonth), "Rp 41.127.038", "32 nota"]);
    expect(card("Pengeluaran Perlengkapan (Habis Pakai)")).toHaveTextContent("Rp 866.110");
    // The lifetime asset value is gone, even when the API still sends it.
    expect(within(cards).queryByText(/Valuasi Aset|Seumur hidup|barang aktif/)).not.toBeInTheDocument();
    expect(card("Serapan Budget Promosi")).toHaveTextContent("Rp 611.020");
    expect(card("Biaya Overhead Operasional")).toHaveTextContent("Rp 18.585.781Operasional · 49 nota");

    fireEvent.change(screen.getByLabelText("Periode"), { target: { value: "all" } });
    await waitFor(() => expect(api.getShoppingSummary).toHaveBeenLastCalledWith({}));
    expect(lines("Serapan Bahan Baku").slice(0, 2)).toEqual(["Serapan Bahan Baku", "Semua Tanggal"]);
    // On the Peralatan tab the cards keep the selected period too.
    fireEvent.change(screen.getByLabelText("Periode"), { target: { value: "year" } });
    await waitFor(() => expect(api.getShoppingSummary).toHaveBeenLastCalledWith(periodRange("year")));
    fireEvent.click(within(kinds()).getByRole("button", { name: "Peralatan" }));
    expect(api.getShoppingSummary).toHaveBeenLastCalledWith(periodRange("year"));
    expect(lines("Serapan Budget Promosi").slice(0, 2)).toEqual(["Serapan Budget Promosi", rekapLabel(periodRange("year"))]);
  });

  it("exports every nota of the tab and period to Excel, laid out like the rekap sheet", async () => {
    api.getPurchaseNotas.mockResolvedValue(notaPage([postedNota(7), postedNota(8, { date: "2026-10-02" })], 222000));
    renderShopping();
    await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    fireEvent.click(screen.getByRole("button", { name: "Export Excel" }));

    await waitFor(() => expect(XLSX.writeFile).toHaveBeenCalledTimes(1));
    expect(api.getPurchaseNotas).toHaveBeenLastCalledWith({ search: "", page: 1, pageSize: 500, ...thisMonth });
    const [workbook, fileName] = XLSX.writeFile.mock.calls[0];
    expect(fileName).toBe(`Belanja-Bahan-Baku-${thisMonth.from}_${thisMonth.to}.xlsx`);
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { header: 1, defval: "" });
    expect(rows[0][0]).toBe("REKAP PENGELUARAN - Bahan Baku");
    expect(rows[1][0]).toBe(`Periode: Bulan Ini (${rangeLabel(thisMonth)})`);
    expect(rows[3]).toEqual(["Tanggal", "Nota", "Toko", "Barang", "Sumber Pembayaran", "Gramasi", "Satuan", "Harga Satuan", "Jumlah"]);
    expect(rows.slice(4, 12)).toEqual([
      ["15 September 2026", "#7", "Pasar Uji", "Gula", "Kasir (Tunai)", 2000, "gr", 15, 30000],
      ["", "", "", "Kopi", "", 1, "kg", 50000, 50000],
      ["", "", "", "Teh", "", 500, "gr", 30, 15000],
      ["", "", "", "Susu", "", 1, "liter", 5000, 5000],
      ["", "", "", "Ongkir", "", 1, "", 10000, 10000],
      ["", "", "", "Diskon Nota (10%)", "", "", "", "", -10000],
      ["", "", "", "PPN 11%", "", "", "", "", 11000],
      ["", "", "", "Total", "", "", "", "", 111000],
    ]);
    expect(rows[12].slice(0, 3)).toEqual(["2 Oktober 2026", "#8", "Pasar Uji"]);
    expect(rows.at(-1)).toEqual(["TOTAL PENGELUARAN", "", "", "2 nota", "", "", "", "", 222000]);
  });

  it("prints the same rekap for PDF, and says when the period has nothing to export", async () => {
    const printed = { document: { open: vi.fn(), write: vi.fn(), close: vi.fn() }, focus: vi.fn(), print: vi.fn(), close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(printed);
    api.getPurchaseNotas.mockResolvedValue(notaPage([postedNota(7)], 111000));
    renderShopping();
    await screen.findByRole("rowgroup", { name: "Nota #7 Pasar Uji" });
    fireEvent.click(screen.getByRole("button", { name: "Export PDF" }));

    await waitFor(() => expect(printed.print).toHaveBeenCalledTimes(1));
    expect(open).toHaveBeenCalledWith("", "_blank");
    const html = printed.document.write.mock.calls.at(-1)[0];
    expect(html).toContain("<h1>REKAP PENGELUARAN - Bahan Baku</h1>");
    expect(html).toContain(`Periode: Bulan Ini (${rangeLabel(thisMonth)})`);
    expect(html).toContain("<td class=\"\">Gula</td>");
    expect(html).toContain("-Rp 10.000");
    expect(html).toContain("Rp 111.000");
    expect(html).toContain("TOTAL PENGELUARAN");

    api.getPurchaseNotas.mockResolvedValue(notaPage([], 0));
    fireEvent.change(screen.getByLabelText("Periode"), { target: { value: "today" } });
    fireEvent.click(screen.getByRole("button", { name: "Export PDF" }));
    expect(await screen.findByText("Tidak ada nota untuk diexport pada periode ini.")).toBeInTheDocument();
    expect(printed.close).toHaveBeenCalled();
    expect(printed.print).toHaveBeenCalledTimes(1);
    open.mockRestore();
  });
});
