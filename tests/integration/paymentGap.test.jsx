import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import Dashboard from "../../src/features/dashboard/pages/DashboardPage";
import { PaymentGapPage } from "../../src/features/paymentGap";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  getPaymentSourceGap: vi.fn(),
  getPaymentSourceGapReasons: vi.fn(),
  getPaymentSourceGapSpending: vi.fn(),
  startPaymentSourceMatch: vi.fn(),
  updatePaymentSourceActuals: vi.fn(),
  // Pengeluaran, where a nota opens.
  getBelanjaNotas: vi.fn(),
  getIntegrationStatus: vi.fn(async () => ({ data: { success: true, data: { loyalty: false } } })),
  getMerks: vi.fn(async () => ({ data: { data: [] } })),
  getPaymentSources: vi.fn(async () => ({ data: { data: [] } })),
  getPurchaseDrafts: vi.fn(async () => ({ data: { data: [] } })),
  getShoppingSummary: vi.fn(async () => ({ data: { data: null } })),
  getShoppingSuppliers: vi.fn(async () => ({ data: { data: [] } })),
  getStockItems: vi.fn(async () => ({ data: { data: [] } })),
  getSupplyItems: vi.fn(async () => ({ data: { data: [] } })),
  getSupplyPurchaseDrafts: vi.fn(async () => ({ data: { data: [] } })),
  updatePostedNota: vi.fn(async () => ({ data: { success: true } })),
}));
vi.mock("../../src/components/dashboard/Metrics", () => ({ default: () => <p>Metrik</p> }));

const income = (key, label, counted, actual = null) => ({ key, label, counted, actual });
// A month as the backend sends it; expectedBalance is given, the rest adds up.
const month = (key, incomeLines, spending, expectedBalance, actualBalance = null) => {
  const incomeTotal = incomeLines.reduce((sum, line) => sum + (line.actual ?? line.counted), 0);
  const spendingTotal = spending.reduce((sum, line) => sum + line.amount, 0);
  return {
    month: key,
    income: incomeLines,
    spending,
    incomeCounted: incomeLines.reduce((sum, line) => sum + line.counted, 0),
    incomeTotal,
    spendingTotal,
    gap: incomeTotal - spendingTotal,
    expectedBalance,
    actualBalance,
    difference: actualBalance === null ? null : actualBalance - expectedBalance,
  };
};
const cash = {
  id: 1,
  name: "Uang Tunai (Kasir)",
  isActive: true,
  role: "cash",
  months: [
    month("2026-11", [income("tunai", "Tunai", 100000)], [{ label: "Bahan Baku", amount: 40000 }], 60000, 60000),
    month("2026-12", [income("tunai", "Tunai", 0)], [], 60000),
  ],
};
const sales = {
  id: 2,
  name: "Rek. Penjualan (Mandiri)",
  isActive: true,
  role: "sales",
  months: [
    month(
      "2026-11",
      [income("qris", "QRIS", 500000), income("shopeefood", "ShopeeFood", 200000, 150000)],
      [{ label: "Bahan Baku", amount: 600000 }, { label: "Operasional", amount: 100000 }],
      -50000,
      -70000
    ),
    month("2026-12", [income("qris", "QRIS", 300000), income("shopeefood", "ShopeeFood", 0)], [], 250000),
  ],
};
const answer = (sources, months = ["2026-11", "2026-12"]) => ({ data: { success: true, data: { months, sources } } });
// The same with what Claude read in the Google Sheet: pemasukan and pengeluaran
// of Rek. Penjualan in November (Rp 150.000 of ShopeeFood was typed already).
const matched = ({ status = "done", message = "", sheet } = {}) => {
  const data = answer([
    cash,
    {
      ...sales,
      months: [
        {
          ...sales.months[0],
          sheet: sheet === null ? null : {
            income: { qris: 510000, shopeefood: 150000 },
            spending: { "Bahan Baku": 600000, Operasional: 130000 },
            incomeTotal: 660000,
            spendingTotal: 730000,
            gap: -70000,
          },
        },
        { ...sales.months[1], sheet: null },
      ],
    },
  ]);
  data.data.data.match = { isReady: true, status, message };
  data.data.data.sheet = sheet === null ? null : {
    cash: 55000,
    months: {
      "2026-11": { spending: { "Bahan Baku": 640000, Operasional: 130000 }, isTotalFound: true, isIncomeFound: false },
    },
  };
  return data;
};
// Why November differs, as the backend works it out.
const SHEET = "https://docs.google.com/spreadsheets/d/uji/edit?gid=";
const reasons = (changes = {}) => {
  const order = (code, amount, isExact) => ({
    code, date: "2026-11-05", time: "09:15", customer: "Uji", amount, why: { isEarly: false, isExact, isOnly: false, twin: null },
  });
  const swapped = {
    high: "tunai", low: "qris", amount: 10000, over: 10000, short: 10000, firstDay: "2026-07-25", ways: "many",
    leads: [order("2611-0007", 10000, true)], others: [order("2611-0008", 5000, false), order("2611-0009", 5000, false)],
  };
  const line = (key, label, pos, sheet, extra) => ({
    key, label, pos, sheet, isInSheet: true, isTyped: false, counted: pos, orders: 0, fee: 0, until: null, swapped: null,
    doubles: { count: 0, first: [] }, url: `${SHEET}600#gid=600&range=G2${sheet % 7}`, ...extra,
  });
  const item = (name, amount, sourceId, extra) => ({ name, date: "2026-11-10", store: "Toko", sourceId, category: "Operasional", amount, ...extra });
  return {
    data: {
      success: true,
      data: {
        month: "2026-11",
        isChanged: false,
        isReadable: true,
        links: { summary: `${SHEET}600`, month: `${SHEET}601` },
        income: [
          line("tunai", "Tunai", 110000, 100000, {
            orders: 9,
            swapped,
          }),
          line("qris", "QRIS", 500000, 510000, { orders: 20, swapped }),
          line("shopeefood", "ShopeeFood", 150000, 150000, { isTyped: true, counted: 200000, orders: 5, fee: 50000 }),
        ],
        spending: {
          differences: [
            {
              kind: "source",
              effect: [{ sourceId: 2, category: "Operasional", amount: -25000 }, { sourceId: 1, category: "Operasional", amount: 25000 }],
              sheet: [item("Token Listrik", 25000, 2, { line: 340 })],
              pos: [item("Listrik", 25000, 1, { nota: 879 })],
              url: `${SHEET}601#gid=601&range=A340:I340`,
            },
            {
              kind: "sheet",
              effect: [{ sourceId: 1, category: "Bahan Baku", amount: -3000 }],
              sheet: [item("Es Batu", 3000, 1, { line: 12, category: "Bahan Baku" })],
              pos: [],
              url: `${SHEET}601#gid=601&range=A12:I12`,
            },
          ],
          uncounted: [],
          links: [{ sourceId: null, url: `${SHEET}600#gid=600&range=B1:C9` }, { sourceId: 2, url: `${SHEET}600#gid=600&range=I1:J9` }],
        },
        biggest: {
          sheet: [
            { name: "Es Kristal", category: "Bahan Baku", date: "2026-11-03", amount: 40000, sourceId: 1, line: 20, url: SHEET },
            { name: "Mesin Espresso", category: "Bahan Baku", date: "2026-11-02", amount: 610000, sourceId: 2, line: 9, url: SHEET },
          ],
          pos: [
            { name: "Es Kristal", category: "Bahan Baku", date: "2026-11-03", amount: 40000, sourceId: 1 },
            { name: "Mesin Kopi", category: "Bahan Baku", date: "2026-11-02", amount: 600000, sourceId: 2 },
          ],
        },
        ...changes,
      },
    },
  };
};
const cellsOf = (row) => within(row).getAllByRole("cell").map((cell) => cell.textContent);
const rowOf = (name) => screen.getByRole("rowheader", { name }).closest("tr");

describe("Gap Rekening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getPaymentSourceGap.mockResolvedValue(answer([cash, sales]));
    api.updatePaymentSourceActuals.mockResolvedValue({ data: { success: true } });
  });

  it("opens on Rek. Penjualan with pemasukan, pengeluaran and gap per month, and the total", async () => {
    renderWithProviders(<PaymentGapPage />);
    expect(await screen.findByRole("table", { name: "Gap Rek. Penjualan (Mandiri)" })).toBeInTheDocument();

    // The typed uang masuk counts; the POS figure stays readable next to it.
    // The saldo of Uang Tunai and Rek. Penjualan is there every month.
    expect(within(screen.getByRole("table", { name: /^Gap Rek. Penjualan/ })).getAllByRole("columnheader").slice(4, 7).map((head) => head.textContent)).toEqual([
      "Saldo Uang Tunai", "Saldo Rek. Penjualan", "Saldo Asli",
    ]);
    expect(cellsOf(rowOf("November 2026")).slice(0, 7)).toEqual([
      "Rp 650.000Di POS Rp 700.000", "Rp 700.000", "-Rp 50.000", "Rp 60.000", "-Rp 50.000", "-Rp 70.000", "-Rp 20.000",
    ]);
    expect(cellsOf(rowOf("Desember 2026")).slice(0, 7)).toEqual([
      "Rp 300.000", "Rp 0", "Rp 300.000", "Rp 60.000", "Rp 250.000", "-", "-",
    ]);
    expect(cellsOf(rowOf("Total 2026")).slice(0, 3)).toEqual(["Rp 950.000", "Rp 700.000", "Rp 250.000"]);

    // Another rekening from its card, whose real saldo matches.
    const cards = within(screen.getByRole("group", { name: "Rekening" }));
    const cashCard = cards.getByRole("button", { name: /Uang Tunai/ });
    expect(cashCard).toHaveTextContent("Rp 60.000Selisih November 2026: Cocok");
    fireEvent.click(cashCard);
    expect(cashCard).toHaveAttribute("aria-pressed", "true");
    expect(cellsOf(rowOf("November 2026")).slice(0, 7)).toEqual([
      "Rp 100.000", "Rp 40.000", "Rp 60.000", "Rp 60.000", "-Rp 50.000", "Rp 60.000", "Cocok",
    ]);
  });

  it("works the gap out while typing and saves only what changed", async () => {
    renderWithProviders(<PaymentGapPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Cocokkan Desember 2026" }));
    const dialog = within(screen.getByRole("dialog", { name: "Rek. Penjualan (Mandiri) · Desember 2026" }));
    expect(dialog.getByRole("button", { name: "Simpan" })).toBeDisabled();

    fireEvent.change(dialog.getByLabelText("Uang masuk asli QRIS"), { target: { value: "290.000" } });
    fireEvent.change(dialog.getByLabelText(/Saldo asli/), { target: { value: "240000" } });
    expect(dialog.getByLabelText("Uang masuk asli QRIS")).toHaveValue("290.000");
    expect(dialog.getByText("Total Pemasukan").closest("tr")).toHaveTextContent("Rp 290.000");
    expect(dialog.getByText("Saldo seharusnya").parentElement).toHaveTextContent("Rp 240.000");
    expect(dialog.getByText("Selisih").parentElement).toHaveTextContent("Cocok");

    fireEvent.click(dialog.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(api.updatePaymentSourceActuals.mock.calls[0][0]).toEqual({
      id: 2, month: "2026-12", income: { qris: 290000 }, balance: 240000,
    });
    // The report is read again.
    expect(api.getPaymentSourceGap).toHaveBeenCalledTimes(2);
  });

  it("empties a typed figure, so the POS one counts again", async () => {
    renderWithProviders(<PaymentGapPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Cocokkan November 2026" }));
    const field = screen.getByLabelText("Uang masuk asli ShopeeFood");
    expect(field).toHaveValue("150.000");
    fireEvent.change(field, { target: { value: "" } });
    expect(screen.getByText("Total Pemasukan").closest("tr")).toHaveTextContent("Rp 700.000");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(api.updatePaymentSourceActuals).toHaveBeenCalled());
    expect(api.updatePaymentSourceActuals.mock.calls[0][0]).toEqual({ id: 2, month: "2026-11", income: { shopeefood: null } });
  });

  it("keeps the dialog and what was typed when saving fails", async () => {
    api.updatePaymentSourceActuals.mockRejectedValue({ response: { data: { message: "Bulan tidak valid." } } });
    renderWithProviders(<PaymentGapPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Cocokkan Desember 2026" }));
    fireEvent.change(screen.getByLabelText(/Saldo asli/), { target: { value: "5000" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Bulan tidak valid.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Saldo asli/)).toHaveValue("5.000");
  });

  it("shows one year at a time, the saldo counted on from the years before", async () => {
    const months = ["2026-11", "2026-12", "2027-01"];
    const next = month("2027-01", [income("qris", "QRIS", 100000), income("shopeefood", "ShopeeFood", 0)], [], 350000);
    api.getPaymentSourceGap.mockResolvedValue(answer([{ ...sales, months: [...sales.months, next] }], months));
    renderWithProviders(<PaymentGapPage />);

    expect(await screen.findByLabelText("Tahun")).toHaveValue("2027");
    expect(cellsOf(rowOf("Januari 2027"))[3]).toContain("Rp 350.000");
    expect(screen.queryByText(/^Sebelum/)).not.toBeInTheDocument();
    expect(screen.queryByRole("rowheader", { name: "Desember 2026" })).not.toBeInTheDocument();
    expect(cellsOf(rowOf("Total 2027")).slice(0, 3)).toEqual(["Rp 100.000", "Rp 0", "Rp 100.000"]);

    fireEvent.change(screen.getByLabelText("Tahun"), { target: { value: "2026" } });
    expect(rowOf("Desember 2026")).toBeInTheDocument();
  });

  it("lets money of no known rekening only be looked at, and offers a retry when loading fails", async () => {
    const unlinked = {
      id: null, name: "Tanpa Rekening", isActive: true, role: null,
      months: [month("2026-12", [income("manual", "Saldo Masuk", 0)], [{ label: "Bahan Baku", amount: 5000 }], -5000)],
    };
    api.getPaymentSourceGap.mockRejectedValueOnce(new Error("putus"));
    api.getPaymentSourceGap.mockResolvedValue(answer([unlinked], ["2026-12"]));
    renderWithProviders(<PaymentGapPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Coba lagi" }));

    fireEvent.click(await screen.findByRole("button", { name: "Rincian Desember 2026" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Bahan Baku")).toBeInTheDocument();
    expect(dialog.queryByRole("textbox")).not.toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("puts the Google Sheet's figures under those of the POS once Claude is done", async () => {
    api.getPaymentSourceGap.mockResolvedValueOnce(answer([cash, sales]));
    api.startPaymentSourceMatch.mockResolvedValue(matched({ status: "running", sheet: null }));
    api.getPaymentSourceGap.mockResolvedValue(matched());
    renderWithProviders(<PaymentGapPage />);

    fireEvent.click(await screen.findByRole("button", { name: "Cocokkan dengan AI" }));
    expect(await screen.findByRole("button", { name: "AI mencocokkan..." })).toBeDisabled();
    expect(api.startPaymentSourceMatch).toHaveBeenCalledWith();

    // It asks again by itself until the run is over.
    expect(await screen.findByRole("button", { name: "Cocokkan dengan AI" }, { timeout: 4000 })).toBeEnabled();
    expect(cellsOf(rowOf("November 2026")).slice(0, 3)).toEqual([
      "Rp 650.000Di POS Rp 700.000Sheet Rp 660.000", "Rp 700.000Sheet Rp 730.000", "-Rp 50.000Sheet -Rp 70.000Kenapa?",
    ]);
    expect(rowOf("Desember 2026")).not.toHaveTextContent("Sheet");
  });

  it("adds up the uang masuk of QRIS or a platform and of the kasir on cards, next to the sheet", async () => {
    const cardOf = (label) => screen.getByText(label).closest("div").textContent;
    const picker = () => screen.getByRole("combobox", { name: "Uang masuk dari" });
    const pickedCard = () => [picker().selectedOptions[0].textContent, picker().closest("div").querySelector("dd").textContent];
    const report = matched();
    const [cashSource, salesSource] = report.data.data.sources;
    api.getPaymentSourceGap.mockResolvedValue(report);
    const { unmount } = renderWithProviders(<PaymentGapPage />, { auth: { role: "Admin" } });

    expect(await screen.findByRole("heading", { name: "Uang Masuk November - Desember 2026" })).toBeInTheDocument();
    // The sheet has nothing for December's QRIS nor for the kasir: no sheet total.
    expect(pickedCard()).toEqual(["Total QRIS", "Rp 800.000"]);
    expect(cardOf("Total Kasir (Tunai)")).toBe("Total Kasir (Tunai)Rp 100.000");
    expect(cardOf("Total QRIS + Kasir")).toBe("Total QRIS + KasirRp 900.000");
    unmount();

    // A typed uang masuk counts instead of the POS one, and ShopeeFood only when it is picked.
    const withSheet = (source, index, income, lines) => ({ ...source.months[index], income: lines || source.months[index].income, sheet: { income, spending: {}, incomeTotal: 0, spendingTotal: 0, gap: 0 } });
    report.data.data.sources = [
      { ...cashSource, months: [withSheet(cashSource, 0, { tunai: 100000 }), withSheet(cashSource, 1, { tunai: 0 })] },
      {
        ...salesSource,
        months: [
          withSheet(salesSource, 0, { qris: 510000, shopeefood: 150000 }, [income("qris", "QRIS", 500000, 505000), income("shopeefood", "ShopeeFood", 200000)]),
          withSheet(salesSource, 1, { qris: 300000 }),
        ],
      },
    ];
    renderWithProviders(<PaymentGapPage />, { auth: { role: "Admin" } });
    await screen.findByText("Total QRIS");
    expect(pickedCard()).toEqual(["Total QRIS", "Rp 805.000Sheet Rp 810.000"]);
    expect(cardOf("Total Kasir (Tunai)")).toBe("Total Kasir (Tunai)Rp 100.000Sheet Rp 100.000");
    expect(cardOf("Total QRIS + Kasir")).toBe("Total QRIS + KasirRp 905.000Sheet Rp 910.000");

    expect([...picker().options].map((option) => option.textContent)).toEqual([
      "Total QRIS", "Total ShopeeFood", "Total GrabFood", "Total GoFood",
    ]);
    fireEvent.change(picker(), { target: { value: "shopeefood" } });
    expect(pickedCard()).toEqual(["Total ShopeeFood", "Rp 200.000Sheet Rp 150.000"]);
    expect(cardOf("Total QRIS + Kasir")).toBe("Total QRIS + KasirRp 905.000Sheet Rp 910.000");
    // It stays picked in another month.
    fireEvent.click(screen.getByRole("button", { name: "Desember" }));
    expect(pickedCard()).toEqual(["Total ShopeeFood", "Rp 0"]);
  });

  it("takes the uang keluar of Uang Tunai and Rek. Penjualan off their uang masuk, for the sheet and the POS", async () => {
    const rowsOf = (title) =>
      within(screen.getByRole("table", { name: `Sisa uang di ${title}` })).getAllByRole("row").map((row) =>
        [...row.children].map((cell) => cell.textContent)
      );
    const report = matched();
    const [cashSource, salesSource] = report.data.data.sources;
    // Niskala pays, but takes in no sales: it has no part in it.
    const niskala = {
      id: 3, name: "Rek. Perusahaan Niskala", isActive: true, role: null,
      months: ["2026-11", "2026-12"].map((key) => month(key, [income("lainnya", "Saldo Masuk", 0)], [{ label: "Operasional", amount: 900000 }], -900000)),
    };
    report.data.data.sources = [cashSource, salesSource, niskala];
    api.getPaymentSourceGap.mockResolvedValue(report);
    const { unmount } = renderWithProviders(<PaymentGapPage />, { auth: { role: "Admin" } });

    expect(await screen.findByRole("heading", { name: "Sisa Uang November - Desember 2026" })).toBeInTheDocument();
    expect(rowsOf("POS")).toEqual([
      ["POS", "Uang Tunai", "Rek. Penjualan", "Total"],
      ["Uang Masuk", "Rp 100.000", "Rp 950.000", "Rp 1.050.000"],
      ["− Uang KeluarRincian", "Rp 40.000", "Rp 700.000", "Rp 740.000"],
      ["= Sisa", "Rp 60.000", "Rp 250.000", "Rp 310.000"],
    ]);
    // The sheet has nothing for some months: no sum of only a part of them.
    expect(screen.queryByRole("table", { name: "Sisa uang di Sheet" })).not.toBeInTheDocument();
    unmount();

    const withSheet = (source, figures) => ({
      ...source,
      months: source.months.map((row, index) => {
        const [incomeTotal, spendingTotal] = figures[index];
        return { ...row, sheet: { income: {}, spending: {}, incomeTotal, spendingTotal, gap: incomeTotal - spendingTotal } };
      }),
    });
    report.data.data.sources = [
      withSheet(cashSource, [[100000, 45000], [0, 0]]),
      withSheet(salesSource, [[660000, 730000], [20000, 30000]]),
      niskala,
    ];
    renderWithProviders(<PaymentGapPage />, { auth: { role: "Admin" } });
    await screen.findByRole("table", { name: "Sisa uang di Sheet" });
    expect(rowsOf("Sheet")).toEqual([
      ["Sheet", "Uang Tunai", "Rek. Penjualan", "Total"],
      ["Uang Masuk", "Rp 100.000", "Rp 680.000", "Rp 780.000"],
      ["− Uang KeluarRincian", "Rp 45.000", "Rp 760.000", "Rp 805.000"],
      ["= Sisa", "Rp 55.000", "-Rp 80.000", "-Rp 25.000"],
    ]);
  });

  it("shows one month with the filter: cards, table and both modals", async () => {
    const report = matched();
    const [cashSource, salesSource] = report.data.data.sources;
    const withSheet = (source, figures) => ({
      ...source,
      months: source.months.map((row, index) => {
        const [incomeTotal, spendingTotal] = figures[index];
        return { ...row, sheet: { income: {}, spending: {}, incomeTotal, spendingTotal, gap: incomeTotal - spendingTotal } };
      }),
    });
    report.data.data.sources = [
      withSheet(cashSource, [[100000, 45000], [0, 0]]),
      withSheet(salesSource, [[660000, 730000], [320000, 30000]]),
    ];
    api.getPaymentSourceGap.mockResolvedValue(report);
    api.getPaymentSourceGapSpending.mockReturnValue(new Promise(() => {}));
    renderWithProviders(<PaymentGapPage />, { auth: { role: "Admin" } });

    const filter = within(await screen.findByRole("group", { name: "Bulan" }));
    const cards = within(screen.getByRole("group", { name: "Rekening" }));
    const pressed = () => filter.getByRole("button", { pressed: true }).textContent;
    const remainder = (title) => within(screen.getByRole("table", { name: `Sisa uang di ${title}` })).getByRole("row", { name: /= Sisa/ }).textContent;
    expect(filter.getAllByRole("button").map((button) => button.textContent)).toEqual(["Semua Bulan", "November", "Desember"]);
    expect(pressed()).toBe("Semua Bulan");
    expect(cards.getByRole("button", { name: /Rek. Penjualan/ })).toHaveTextContent("Rp 250.000Sheet Rp 220.000");

    fireEvent.click(filter.getByRole("button", { name: "Desember" }));
    expect(screen.getByRole("heading", { name: "Uang Masuk Desember 2026" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sisa Uang Desember 2026" })).toBeInTheDocument();
    expect(screen.getByText("Total QRIS").closest("div")).toHaveTextContent("Rp 300.000");
    expect(remainder("POS")).toBe("= SisaRp 0Rp 300.000Rp 300.000");
    expect(remainder("Sheet")).toBe("= SisaRp 0Rp 290.000Rp 290.000");
    // The gap of that month alone; the real saldo typed in November is not of it.
    expect(cards.getByRole("button", { name: /Rek. Penjualan/ })).toHaveTextContent(/Rp 300\.000Sheet Rp 290\.000$/);
    // The table holds that month alone: no row for the months before, no total.
    expect(screen.queryByRole("rowheader", { name: "November 2026" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Sebelum/)).not.toBeInTheDocument();
    expect(cellsOf(rowOf("Desember 2026")).slice(0, 3)).toEqual(["Rp 300.000Sheet Rp 320.000", "Rp 0Sheet Rp 30.000", expect.stringMatching(/^Rp 300\.000Sheet Rp 290\.000/)]);
    expect(screen.queryByRole("rowheader", { name: "Total 2026" })).not.toBeInTheDocument();

    // Rincian and Lihat Hasil open on that month.
    fireEvent.click(screen.getByRole("button", { name: "Rincian uang keluar di POS" }));
    const details = within(screen.getByRole("dialog", { name: "Uang Keluar November - Desember 2026" }));
    expect(details.getByRole("button", { name: "Desember" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(details.getByRole("button", { name: "Tutup" }));
    fireEvent.click(screen.getByRole("button", { name: "Lihat Hasil" }));
    const result = within(screen.getByRole("dialog", { name: "Pemasukan & Pengeluaran 2026" }));
    expect(result.getByRole("button", { name: "Desember" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(result.getByRole("button", { name: "Tutup" }));

    fireEvent.click(filter.getByRole("button", { name: "Semua Bulan" }));
    expect(rowOf("Total 2026")).toBeInTheDocument();
  });

  describe("Rincian of the uang keluar", () => {
    const tabUrl = `${SHEET}601#gid=601`;
    const bought = (name, sourceId, category, amount, extra) => ({
      month: "2026-11", date: "2026-11-10", store: "Toko", name, sourceId, category, amount, ...extra,
    });
    const details = (changes = {}) => ({
      data: {
        success: true,
        data: {
          year: "2026",
          hasSheet: true,
          message: null,
          months: [{ month: "2026-11", url: tabUrl, isReadable: true }, { month: "2026-12", url: null, isReadable: false }],
          sheet: [
            bought("Es Batu", 1, "Bahan Baku", 40000, { line: 12, url: `${tabUrl}&range=A12:I12` }),
            bought("Token Listrik", 2, "Operasional", 130000, { line: 340, url: `${tabUrl}&range=A340:I340` }),
            bought("Parkir", 1, "Operasional", 5000, { line: 341, url: `${tabUrl}&range=A341:I341` }),
            ...Array.from({ length: 24 }, (_, index) =>
              bought(`Kopi ${index + 1}`, 2, "Bahan Baku", 25000, { line: index + 20, url: `${tabUrl}&range=A${index + 20}` })
            ),
          ],
          pos: [
            bought("Kopi Arabika", 2, "Bahan Baku", 600000, { nota: 7, sheet: { lines: [20, 43], url: `${tabUrl}&range=A20:I43` } }),
            bought("Listrik", 2, "Operasional", 100000, { nota: 8, sheet: null }),
            { ...bought("Es Batu", 1, "Bahan Baku", 40000, { nota: 9, sheet: null }), month: "2026-12", date: "2026-12-02" },
          ],
          ...changes,
        },
      },
    });
    // The page with the sheet's figures for both rekening, and Rincian clicked.
    const openDetails = async (title) => {
      const report = matched();
      const [cashSource, salesSource] = report.data.data.sources;
      const sheetOf = (spending) => {
        const spendingTotal = Object.values(spending).reduce((sum, amount) => sum + amount, 0);
        return { income: {}, spending, incomeTotal: 0, spendingTotal, gap: -spendingTotal };
      };
      const withSheet = (source, spending) => ({
        ...source, months: [{ ...source.months[0], sheet: sheetOf(spending) }, { ...source.months[1], sheet: sheetOf({}) }],
      });
      report.data.data.sources = [
        withSheet(cashSource, { "Bahan Baku": 40000, Operasional: 0 }),
        withSheet(salesSource, { "Bahan Baku": 600000, Operasional: 130000 }),
      ];
      api.getPaymentSourceGap.mockResolvedValue(report);
      renderWithProviders(<PaymentGapPage />, { auth: { role: "Admin" } });
      fireEvent.click(await screen.findByRole("button", { name: `Rincian uang keluar di ${title}` }));
      return within(screen.getByRole("dialog", { name: "Uang Keluar November - Desember 2026" }));
    };
    const linesOf = (dialog) =>
      within(dialog.getByRole("list", { name: "Uang keluar per kategori" })).getAllByRole("button", { expanded: false }).map((line) => line.textContent);

    it("says per kategori what it went to, each barang with a link to its row in the sheet", async () => {
      api.getPaymentSourceGapSpending.mockResolvedValue(details());
      const dialog = await openDetails("Sheet");
      expect(await dialog.findByText("Rp 775.000")).toBeInTheDocument();
      expect(api.getPaymentSourceGapSpending).toHaveBeenCalledWith("2026");
      expect(linesOf(dialog)).toEqual(["Bahan Baku25 barang · 83%Rp 640.000", "Operasional2 barang · 17%Rp 135.000"]);
      // A month that could not be read, and rows SUMMARY leaves out, are said.
      expect(dialog.getByText("Tab Desember di sheet tidak bisa dibaca.")).toBeInTheDocument();
      expect(within(dialog.getByRole("region", { name: "Beda dengan SUMMARY" })).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
        "November · Uang Tunai · OperasionalDi tab November Rp 5.000, di SUMMARY Rp 0",
      ]);

      fireEvent.click(dialog.getByRole("button", { name: /^Operasional/ }));
      const link = dialog.getByRole("link", { name: "Baris 340 di sheet" });
      expect(link).toHaveAttribute("href", `${tabUrl}&range=A340:I340`);
      expect(link).toHaveAttribute("target", "_blank");
      expect(link.closest("li")).toHaveTextContent("Token Listrik10 Nov · Toko · Rek. Penjualan · Baris 340 di sheetRp 130.000");
      // The biggest first, and not a whole year at once.
      fireEvent.click(dialog.getByRole("button", { name: /^Bahan Baku/ }));
      expect(dialog.getAllByRole("link")).toHaveLength(22);
      fireEvent.click(dialog.getByRole("button", { name: "Lihat semua 25 barang" }));
      expect(dialog.getAllByRole("link")).toHaveLength(27);

      fireEvent.click(dialog.getByRole("button", { name: "Uang Tunai" }));
      expect(linesOf(dialog)).toEqual(["Bahan Baku1 barang · 89%Rp 40.000", "Operasional1 barang · 11%Rp 5.000"]);
      fireEvent.click(dialog.getByRole("button", { name: "November" }));
      expect(dialog.getByRole("link", { name: "Tab November di sheet" })).toHaveAttribute("href", tabUrl);
      fireEvent.click(dialog.getByRole("button", { name: "Desember" }));
      expect(dialog.getByText("Tidak ada uang keluar.")).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("shows the POS side with the rows of the sheet its notas are written in", async () => {
      api.getPaymentSourceGapSpending.mockResolvedValue(details());
      const dialog = await openDetails("POS");
      expect(await dialog.findByText("Rp 740.000")).toBeInTheDocument();
      fireEvent.click(dialog.getByRole("button", { name: /^Bahan Baku/ }));
      fireEvent.click(dialog.getByRole("button", { name: /^Operasional/ }));
      expect(dialog.getByRole("link", { name: "Baris 20-43 di sheet" }).closest("li")).toHaveTextContent("Kopi Arabika10 Nov · Toko · Rek. Penjualan · Nota #7 · Baris 20-43 di sheet");
      expect(dialog.getByText("Listrik").closest("li")).toHaveTextContent("Nota #8 · Tidak ketemu di sheet");
      // Of a month that could not be read nothing is claimed.
      expect(dialog.getByText("Es Batu").closest("li")).toHaveTextContent(/Nota #9Rp 40\.000$/);
    });

    it("still shows the POS without a sheet, or when it can't be read, and tries again after an error", async () => {
      const noSheet = { hasSheet: false, sheet: [], months: [{ month: "2026-11", url: null, isReadable: false }, { month: "2026-12", url: null, isReadable: false }] };
      api.getPaymentSourceGapSpending
        .mockRejectedValueOnce({ response: { data: { message: "Server sibuk." } } })
        .mockResolvedValueOnce(details(noSheet));
      const dialog = await openDetails("POS");
      expect(await dialog.findByRole("alert")).toHaveTextContent("Server sibuk.");
      fireEvent.click(dialog.getByRole("button", { name: "Coba lagi" }));
      expect(await dialog.findByText("Rp 740.000")).toBeInTheDocument();
      expect(dialog.queryByRole("group", { name: "Catatan" })).not.toBeInTheDocument();
      expect(dialog.queryByText(/tidak bisa dibaca|Tidak ketemu/)).not.toBeInTheDocument();
    });
  });

  it("shows the sheet's gap on the cards of Uang Tunai and Rek. Penjualan only", async () => {
    const report = matched();
    const [cashSource, salesSource] = report.data.data.sources;
    const sheetOf = (gap) => ({ income: {}, spending: {}, incomeTotal: gap, spendingTotal: 0, gap });
    const withSheet = (source, gaps) => ({
      ...source,
      months: source.months.map((row, index) => ({ ...row, sheet: gaps[index] === null ? null : sheetOf(gaps[index]) })),
    });
    report.data.data.sources = [
      withSheet(cashSource, [45000, 15000]),
      withSheet(salesSource, [-70000, 20000]),
      withSheet({ ...salesSource, id: 3, name: "Rek. Perusahaan Niskala", role: null }, [-900000, null]),
    ];
    api.getPaymentSourceGap.mockResolvedValue(report);
    renderWithProviders(<PaymentGapPage />);

    const cards = within(await screen.findByRole("group", { name: "Rekening" }));
    // All months of the sheet together; orange only when the POS says otherwise.
    expect(cards.getByRole("button", { name: /Uang Tunai/ })).toHaveTextContent("Rp 60.000Sheet Rp 60.000");
    expect(cards.getByText("Sheet Rp 60.000")).not.toHaveClass("text-[#f6b100]");
    expect(cards.getByRole("button", { name: /Rek. Penjualan/ })).toHaveTextContent("Rp 250.000Sheet -Rp 50.000");
    expect(cards.getByText("Sheet -Rp 50.000")).toHaveClass("text-[#f6b100]");
    expect(cards.getByRole("button", { name: /Niskala/ })).not.toHaveTextContent("Sheet");
  });

  it("says why Claude could not match, and why it can't start", async () => {
    api.getPaymentSourceGap.mockResolvedValue(matched({ status: "failed", message: "Saldo API Claude habis.", sheet: null }));
    api.startPaymentSourceMatch.mockRejectedValue({ response: { data: { message: "Isi API key Claude dulu." } } });
    renderWithProviders(<PaymentGapPage />);

    expect(await screen.findByText("Saldo API Claude habis.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cocokkan dengan AI" }));
    expect(await screen.findByText("Isi API key Claude dulu.")).toBeInTheDocument();
  });

  it("keeps Lihat Hasil off with a spinner while the AI reads, also over an older result, and opens nothing when it fails", async () => {
    api.getPaymentSourceGap.mockResolvedValueOnce(matched());
    api.startPaymentSourceMatch.mockResolvedValue(matched({ status: "running" }));
    api.getPaymentSourceGap.mockResolvedValue(matched({ status: "failed", message: "Saldo API Claude habis." }));
    const { container } = renderWithProviders(<PaymentGapPage />);

    expect(await screen.findByRole("button", { name: "Lihat Hasil" })).toBeEnabled();
    expect(container.querySelector(".animate-spin")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cocokkan dengan AI" }));
    const running = await screen.findByRole("button", { name: "AI mencocokkan..." });
    expect(running.querySelector(".animate-spin")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Lihat Hasil" })).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    expect(await screen.findByText("Saldo API Claude habis.", {}, { timeout: 4000 })).toBeInTheDocument();
    expect(container.querySelector(".animate-spin")).toBeNull();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // The older result can still be looked at.
    fireEvent.click(screen.getByRole("button", { name: "Lihat Hasil" }));
    expect(screen.getByRole("dialog", { name: "Pemasukan & Pengeluaran 2026" })).toBeInTheDocument();
  });

  it("opens a big modal once the AI is done, with the sheet's tables and formulas next to the POS", async () => {
    api.getPaymentSourceGap.mockResolvedValueOnce(answer([cash, sales]));
    api.startPaymentSourceMatch.mockResolvedValue(matched({ status: "running", sheet: null }));
    api.getPaymentSourceGap.mockResolvedValue(matched());
    renderWithProviders(<PaymentGapPage />);

    await screen.findByRole("table", { name: "Gap Rek. Penjualan (Mandiri)" });
    expect(screen.queryByRole("button", { name: "Lihat Hasil" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cocokkan dengan AI" }));
    expect(await screen.findByRole("button", { name: "Lihat Hasil" })).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const dialog = await screen.findByRole("dialog", { name: "Pemasukan & Pengeluaran 2026" }, { timeout: 4000 });

    const textOf = (region, row) =>
      within(within(dialog).getByRole("region", { name: region })).getByRole("rowheader", { name: row }).closest("tr").textContent;
    // All months: December has nothing in the sheet yet.
    const gap = "Gap Rek. Penjualan (Mandiri)";
    expect(textOf(gap, "November")).toBe("NovemberRp 660.000Rp 650.000Rp 730.000Rp 700.000-Rp 70.000-Rp 50.000+Rp 20.000Kenapa?");
    expect(textOf(gap, "Desember")).toBe("Desember-Rp 300.000-Rp 0-Rp 300.000-");
    expect(textOf(gap, "Total")).toContain("-Rp 70.000Rp 250.000+Rp 320.000");
    expect(within(dialog).getByText("Gap = QRIS + ShopeeFood − Pengeluaran Rek. Penjualan (Mandiri)")).toBeInTheDocument();
    expect(textOf("Uang Tunai (Kasir)", "Tunai Asli")).toBe("Tunai AsliRp 55.000--");

    fireEvent.click(within(dialog).getByRole("button", { name: "November" }));
    const income = within(dialog).getByRole("region", { name: "Pendapatan November" });
    expect(income).toHaveTextContent("Total = Tunai + QRIS + ShopeeFood");
    // The sheet does not hold this total: said, not hidden.
    expect(income).toHaveTextContent("Total dari sheet tidak ditemukan di sheet, cek lagi.");
    expect(textOf("Pengeluaran November (Semua Rekening)", "Total")).toBe("TotalRp 770.000Rp 740.000-Rp 30.000Kenapa?");
    expect(textOf("Pengeluaran Rek. Penjualan (Mandiri)", "Bahan Baku")).toBe("Bahan BakuRp 600.000Rp 600.000Cocok");
    expect(textOf("Gap November", "Gap")).toBe("Gap-Rp 70.000-Rp 50.000+Rp 20.000Kenapa?");

    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Lihat Hasil" }));
    expect(screen.getByRole("dialog", { name: "Pemasukan & Pengeluaran 2026" })).toBeInTheDocument();
    expect(api.startPaymentSourceMatch).toHaveBeenCalledTimes(1);
  });

  describe("Kenapa?", () => {
    const openResult = async (monthName) => {
      renderWithProviders(<PaymentGapPage />);
      fireEvent.click(await screen.findByRole("button", { name: "Lihat Hasil" }));
      const dialog = within(screen.getByRole("dialog"));
      if (monthName) fireEvent.click(dialog.getByRole("button", { name: monthName }));
      return dialog;
    };
    const linkIn = (element) => within(element).getByRole("link");
    // A card of the figure asked about, "Sheet", "POS" or "Selisih POS dari sheet".
    const card = (dialog, title) => dialog.getByRole("region", { name: title }).textContent;
    // The causes of "Uang masuk" or "Uang keluar", each with what the sheet and
    // the POS have, and one of them opened.
    const causes = (dialog, title) =>
      within(dialog.getByRole("region", { name: `Penyebab ${title}` })).getAllByRole("listitem").map((row) => row.textContent);
    const totalOf = (dialog, title) => dialog.getByText(`Total selisih ${title}`).parentElement.textContent;
    const openCause = async (dialog, title) => {
      const button = await dialog.findByRole("button", { name: new RegExp(`^${title}`) });
      if (button.getAttribute("aria-expanded") === "false") fireEvent.click(button);
      return button.closest("li");
    };
    beforeEach(() => {
      api.getPaymentSourceGap.mockResolvedValue(matched());
      api.getPaymentSourceGapReasons.mockResolvedValue(reasons());
    });

    it("says why a pengeluaran differs, with a link to the rows in the sheet, and changes nothing", async () => {
      const dialog = await openResult("November");
      const card = within(dialog.getByRole("region", { name: "Pengeluaran Rek. Penjualan (Mandiri)" }));
      // Only what differs can be asked about.
      expect(card.queryByRole("button", { name: "Kenapa Bahan Baku" })).not.toBeInTheDocument();
      fireEvent.click(card.getByRole("button", { name: "Kenapa Total" }));

      expect(dialog.getByRole("heading", { name: "Kenapa Pengeluaran Rek. Penjualan (Mandiri) November 2026 beda?" })).toBeInTheDocument();
      await dialog.findByText("Listrik beda rekening");
      // In short first; another rekening's row is no cause here, what is left is said.
      expect(causes(dialog, "Uang keluar")).toEqual([
        "Listrik beda rekeningDi sheet Rek. Penjualan, di POS Uang TunaiSheet Rp 25.000POS Rp 0Selisih kurang Rp 25.000",
        "Pengeluaran lain belum ketemu penyebabnyaSheet -POS -Selisih kurang Rp 5.000",
      ]);
      expect(totalOf(dialog, "uang keluar")).toBe("Total selisih uang keluarkurang Rp 30.000POS lebih sedikit");
      const reason = await openCause(dialog, "Listrik beda rekening");
      expect(reason).toHaveTextContent("Listrik10 Nov · Nota #879 · Baris 340 di sheetRp 25.000");
      expect(linkIn(reason)).toHaveAttribute("href", `${SHEET}601#gid=601&range=A340:I340`);
      expect(linkIn(reason)).toHaveAttribute("target", "_blank");
      expect(dialog.getByRole("link", { name: "Buka tabel di sheet" })).toHaveAttribute("href", `${SHEET}600#gid=600&range=I1:J9`);

      expect(api.getPaymentSourceGapReasons).toHaveBeenCalledWith("2026-11");
      expect(api.updatePaymentSourceActuals).not.toHaveBeenCalled();
      expect(api.startPaymentSourceMatch).not.toHaveBeenCalled();
      fireEvent.click(dialog.getByRole("button", { name: "Kembali" }));
      expect(dialog.getByRole("region", { name: "Pendapatan November" })).toBeInTheDocument();
    });

    it("names the orders that may be on the wrong payment", async () => {
      const dialog = await openResult("November");
      const card = within(dialog.getByRole("region", { name: "Pendapatan November" }));
      fireEvent.click(card.getByRole("button", { name: "Kenapa QRIS" }));
      // The only cause is open at once.
      const reason = (await dialog.findByText("QRIS kurang, Tunai lebih")).closest("li");
      expect(within(reason).getByRole("rowheader", { name: "Tunai" }).closest("tr")).toHaveTextContent(
        "TunaiRp 100.000Rp 110.000lebih Rp 10.000"
      );
      const leads = within(reason).getByRole("region", { name: "Cek 1 order Tunai ini (nominalnya pas)" });
      expect(within(leads).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["2611-00075 Nov, 09.15 · UjiRp 10.000"]);
      // The rest on request.
      const rest = () => within(reason).queryByRole("region", { name: "2 order Tunai lainnya" });
      expect(rest()).not.toBeInTheDocument();
      fireEvent.click(within(reason).getByRole("button", { name: "Lihat 2 order Tunai lainnya" }));
      expect(within(rest()).getAllByRole("listitem")).toHaveLength(2);
      fireEvent.click(within(reason).getByRole("button", { name: "Tutup" }));
      expect(rest()).not.toBeInTheDocument();
      expect(linkIn(reason)).toHaveTextContent("Buka di sheet");
    });

    it("tells a sheet that is behind from a channel it does not have, and reads the platform fee", async () => {
      const report = matched();
      const [november, december] = cash.months;
      const sheet = { income: { tunai: 80000 }, spending: {}, incomeTotal: 80000, spendingTotal: 0, gap: 80000 };
      report.data.data.sources[0] = { ...cash, months: [{ ...november, sheet }, december] };
      api.getPaymentSourceGap.mockResolvedValue(report);
      const [cashLine, qris, shopee] = reasons().data.data.income;
      api.getPaymentSourceGapReasons.mockResolvedValue(
        reasons({
          income: [
            { ...cashLine, swapped: null, until: { date: "2026-11-19", pos: 100000 } },
            { ...qris, swapped: null, key: "gofood", label: "GoFood", pos: 30000, counted: 30000, sheet: 0, isInSheet: false, orders: 1 },
            { ...shopee, isTyped: false, pos: 200000, counted: 200000, sheet: 125000, fee: 50000 },
          ],
        })
      );
      const dialog = await openResult("November");
      const card = within(dialog.getByRole("region", { name: "Pendapatan November" }));
      fireEvent.click(card.getByRole("button", { name: "Kenapa Total" }));
      await dialog.findByText("Tunai di sheet baru sampai 19 Nov");
      expect(causes(dialog, "Uang masuk").slice(0, 3)).toEqual([
        "Potongan ShopeeFood lebih kecil di POSDi sheet 50%, di POS 20%Sheet Rp 125.000POS Rp 200.000Selisih lebih Rp 75.000",
        "GoFood tidak ada di SUMMARYDi POS 1 orderSheet -POS Rp 30.000Selisih lebih Rp 30.000",
        "Tunai di sheet baru sampai 19 NovSampai tanggal itu angkanya samaSheet Rp 100.000POS Rp 110.000Selisih lebih Rp 10.000",
      ]);
      const fee = await openCause(dialog, "Potongan ShopeeFood");
      expect(within(fee).getByRole("rowheader", { name: "Potongan" }).closest("tr")).toHaveTextContent(
        "PotonganRp 125.000 (50%)Rp 50.000 (20%)"
      );
      expect(fee).toHaveTextContent("Pastikan potongannya di laporan keuangan ShopeeFood.");
    });

    it("explains a minus gap: what went out, the biggest belanja, and what differs", async () => {
      const dialog = await openResult();
      fireEvent.click(dialog.getByRole("button", { name: "Kenapa Gap November" }));
      const inSheet = await dialog.findByRole("region", { name: "Kenapa minus di sheet" });
      const inPos = dialog.getByRole("region", { name: "Kenapa minus di POS" });
      // What came in and went out, on both sides.
      expect(card(dialog, "Sheet")).toBe("SheetUang masukRp 660.000Uang keluarRp 730.000Gap-Rp 70.000");
      expect(card(dialog, "POS")).toBe("POSUang masukRp 650.000Uang keluarRp 700.000Gap-Rp 50.000");
      // In words what it is off: no sign, that reads as money that went out.
      expect(card(dialog, "Selisih POS dari sheet")).toBe(
        "Selisih POS dari sheetUang masukkurang Rp 10.000POS lebih sedikitUang keluarkurang Rp 30.000POS lebih sedikit" +
          "Gaplebih Rp 20.000Minus di POS lebih kecil"
      );
      // One card for the sheet and one for the POS, each opened by itself.
      expect(inSheet).toHaveTextContent("Kenapa gap di sheet minus?Keluar Rp 730.000, masuk Rp 660.000-Rp 70.000");
      expect(inPos).toHaveTextContent("Kenapa gap di POS minus?Keluar Rp 700.000, masuk Rp 650.000-Rp 50.000");
      fireEvent.click(within(inSheet).getByRole("button"));
      expect(inSheet).toHaveTextContent("Mesin Espresso2 Nov · Bahan Baku · Baris 9 di sheetRp 610.000");
      expect(inPos).not.toHaveTextContent("Mesin Kopi");
      fireEvent.click(within(inPos).getByRole("button"));
      expect(inPos).toHaveTextContent("Mesin Kopi2 Nov · Bahan BakuRp 600.000");
      // What went out of another rekening is no part of it.
      expect(inSheet).not.toHaveTextContent("Es Kristal");
      expect(inPos).not.toHaveTextContent("Es Kristal");
      // Those of uang masuk and of uang keluar add up to the two on the card.
      expect(causes(dialog, "Uang masuk")).toEqual([
        "QRIS kurang, Tunai lebih1 order Tunai perlu dicekSheet Rp 510.000POS Rp 500.000Selisih kurang Rp 10.000",
      ]);
      expect(causes(dialog, "Uang keluar")).toHaveLength(2);
      expect(totalOf(dialog, "uang keluar")).toBe("Total selisih uang keluarkurang Rp 30.000POS lebih sedikit");

      // Another month closes it.
      fireEvent.click(dialog.getByRole("button", { name: "Desember" }));
      expect(dialog.queryByRole("region", { name: /^Kenapa minus/ })).not.toBeInTheDocument();
    });

    it("says what SUMMARY leaves out, when the sheet changed, and offers a retry", async () => {
      const uncounted = [{
        sourceId: 2, category: "Operasional", labels: { summary: "Lain-lain", tab: "Operasional" }, tab: 160000, summary: 130000,
        cell: "J5", url: `${SHEET}600#gid=600&range=J5`, rows: [{ line: 92, name: "Parkir", date: "2026-11-09", amount: 30000, url: SHEET }],
      }];
      api.getPaymentSourceGapReasons.mockRejectedValueOnce({ response: { data: { message: "Google Sheet tidak bisa dibuka." } } });
      api.getPaymentSourceGapReasons.mockResolvedValue(
        reasons({ isChanged: true, spending: { ...reasons().data.data.spending, uncounted } })
      );
      const dialog = await openResult("November");
      const card = within(dialog.getByRole("region", { name: "Pengeluaran Rek. Penjualan (Mandiri)" }));
      fireEvent.click(card.getByRole("button", { name: "Kenapa Operasional" }));
      expect(await dialog.findByRole("alert")).toHaveTextContent("Google Sheet tidak bisa dibuka.");
      fireEvent.click(dialog.getByRole("button", { name: "Coba lagi" }));

      const reason = await openCause(dialog, "Operasional tidak dihitung di SUMMARY");
      expect(reason).toHaveTextContent("Di tab November ada Rp 160.000Sheet Rp 130.000POS Rp 160.000Selisih lebih Rp 30.000");
      expect(reason).toHaveTextContent('Labelnya "Lain-lain" di SUMMARY, tapi "Operasional" di tab November.');
      expect(reason).toHaveTextContent("Parkir9 Nov · Baris 92 di sheetRp 30.000");
      expect(within(reason).getByRole("link", { name: "Buka sel J5" })).toBeInTheDocument();
      expect(dialog.getByText("Sheet sudah berubah sejak dicocokkan. Klik Cocokkan dengan AI lagi.")).toBeInTheDocument();
    });

    it("is in the dialog of a month too", async () => {
      renderWithProviders(<PaymentGapPage />);
      await screen.findByRole("table", { name: "Gap Rek. Penjualan (Mandiri)" });
      fireEvent.click(screen.getByRole("button", { name: "Cocokkan November 2026" }));
      const dialog = within(screen.getByRole("dialog"));
      expect(api.getPaymentSourceGapReasons).not.toHaveBeenCalled();
      fireEvent.click(dialog.getByRole("button", { name: "Kenapa beda dengan sheet?" }));
      expect(linkIn(await openCause(dialog, "Listrik beda rekening"))).toHaveTextContent("Baris 340 di sheet");
    });

    it("compares the saldo of every month with the sheet, and says which months make it differ", async () => {
      const report = matched();
      const sheetOf = (gap) => ({ income: { tunai: gap }, spending: {}, incomeTotal: gap, spendingTotal: 0, gap });
      const [cashSource, salesSource] = report.data.data.sources;
      // Tunai: 10.000 more in the POS in November, the same in December.
      const [november, december] = cashSource.months;
      cashSource.months = [{ ...november, sheet: sheetOf(50000) }, { ...december, sheet: sheetOf(0) }];
      const other = { ...salesSource, id: 3, name: "Rek. Perusahaan Niskala", role: null };
      report.data.data.sources = [cashSource, salesSource, other];
      api.getPaymentSourceGap.mockResolvedValue(report);
      renderWithProviders(<PaymentGapPage />);

      await screen.findByRole("table", { name: "Gap Rek. Penjualan (Mandiri)" });
      expect(cellsOf(rowOf("November 2026")).slice(3, 5)).toEqual([
        "Rp 60.000Sheet Rp 50.000Beda Rp 10.000Kenapa?", "-Rp 50.000Sheet -Rp 70.000Beda Rp 20.000Kenapa?",
      ]);
      // It is carried along; what the sheet does not have yet is not compared.
      expect(cellsOf(rowOf("Desember 2026")).slice(3, 5)).toEqual(["Rp 60.000Sheet Rp 50.000Beda Rp 10.000Kenapa?", "Rp 250.000"]);

      // The first month: straight to its reasons, of this rekening only.
      fireEvent.click(screen.getByRole("button", { name: "Kenapa Saldo Uang Tunai November 2026" }));
      let dialog = within(screen.getByRole("dialog"));
      expect(dialog.getByRole("heading", { name: "Kenapa Saldo Uang Tunai (Kasir) November 2026 beda?" })).toBeInTheDocument();
      expect((await dialog.findByText("Tunai lebih, QRIS kurang")).closest("li")).toHaveTextContent("Selisih lebih Rp 10.000");
      expect(dialog.queryByText("QRIS kurang, Tunai lebih")).not.toBeInTheDocument();
      expect(dialog.queryByRole("list", { name: "Selisih per bulan" })).not.toBeInTheDocument();
      expect(dialog.queryByText(/^Dijumlahkan dari/)).not.toBeInTheDocument();
      fireEvent.click(dialog.getByRole("button", { name: "Tutup" }));

      // Later: the month it comes from, and why from there.
      fireEvent.click(screen.getByRole("button", { name: "Kenapa Saldo Uang Tunai Desember 2026" }));
      dialog = within(screen.getByRole("dialog"));
      const months = dialog.getByRole("list", { name: "Selisih per bulan" });
      // All that came in and went out up to then.
      expect(dialog.getByText("Dijumlahkan dari November 2026")).toBeInTheDocument();
      expect(card(dialog, "Sheet")).toBe("SheetUang masukRp 50.000Uang keluarRp 0SaldoRp 50.000");
      expect(card(dialog, "Selisih POS dari sheet")).toMatch(/Saldolebih Rp 10\.000POS lebih besar$/);
      expect(within(months).getAllByRole("listitem").map((row) => row.textContent)).toEqual(["November 2026+Rp 10.000Kenapa?"]);
      fireEvent.click(within(months).getByRole("button", { name: "Kenapa November 2026" }));
      expect(dialog.getByRole("heading", { name: "Kenapa Gap Uang Tunai (Kasir) November 2026 beda?" })).toBeInTheDocument();
      expect(await dialog.findByText("Tunai lebih, QRIS kurang")).toBeInTheDocument();
      // The month on top is the one that is explained, and goes back with Kembali.
      expect(dialog.getByRole("button", { name: "November", pressed: true })).toBeInTheDocument();
      fireEvent.click(dialog.getByRole("button", { name: "Kembali" }));
      expect(dialog.getByRole("button", { name: "Desember", pressed: true })).toBeInTheDocument();
      fireEvent.click(dialog.getByRole("button", { name: "Tutup" }));

      // Another rekening keeps its own saldo next to those two; the sheet has none.
      fireEvent.click(screen.getByRole("button", { name: /Rek. Perusahaan Niskala/ }));
      expect(within(screen.getByRole("table", { name: /^Gap Rek. Perusahaan Niskala/ })).getAllByRole("columnheader").slice(4, 7).map((head) => head.textContent)).toEqual([
        "Saldo Uang Tunai", "Saldo Rek. Penjualan", "Saldo Rek. Perusahaan Niskala",
      ]);
      expect(cellsOf(rowOf("November 2026"))[5]).toBe("-Rp 50.000");
    });

    it("answers Kenapa? of a gap in the table", async () => {
      renderWithProviders(<PaymentGapPage />);
      fireEvent.click(await screen.findByRole("button", { name: "Kenapa Gap November 2026" }));
      const dialog = within(screen.getByRole("dialog"));
      expect(await dialog.findByRole("region", { name: "Kenapa minus di POS" })).toBeInTheDocument();
      // Back to the figures of that month.
      fireEvent.click(dialog.getByRole("button", { name: "Kembali" }));
      expect(dialog.getByRole("region", { name: "Pendapatan November" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Kenapa Gap Desember 2026" })).not.toBeInTheDocument();
    });

    describe("a nota in it", () => {
      const nota = (id, itemName, kind = "supply") => ({
        id, kind, date: "2026-11-10", supplierName: "Toko Uji", paymentMethod: "Uang Tunai (Kasir)", total: 25000, subtotal: 25000,
        shippingCost: 0, discountAmount: 0, taxAmount: 0, attachments: [], deletedItems: [],
        items: [{ id: id * 10, itemName, quantity: 1, unitPrice: 25000, total: 25000, category: "Operasional" }],
      });
      const struk = (...parts) => ({ key: `${parts[0].kind}-${parts[0].id}`, date: "2026-11-10", supplierName: "Toko Uji", total: 25000, parts });
      // 13 struk on that day, so two pages; bahan baku has a nota #879 too.
      const pages = {
        1: Array.from({ length: 10 }, (_, index) => struk(index ? nota(index, `Barang ${index}`) : nota(879, "Beras", "raw"))),
        2: [struk(nota(879, "Listrik")), struk(nota(20, "Parkir")), struk(nota(21, "Galon"))],
      };
      const openInPengeluaran = async () => {
        renderWithProviders(<Dashboard />, {
          preloadedState: { user: { _id: 1, name: "Admin", email: "u", phone: "1", role: "Admin", isAuth: true } },
        });
        fireEvent.click(screen.getByRole("button", { name: "Gap Rekening" }));
        fireEvent.click(await screen.findByRole("button", { name: "Lihat Hasil" }));
        const dialog = within(screen.getByRole("dialog"));
        fireEvent.click(dialog.getByRole("button", { name: "November" }));
        fireEvent.click(within(dialog.getByRole("region", { name: "Pengeluaran Rek. Penjualan (Mandiri)" })).getByRole("button", { name: "Kenapa Total" }));
        const reason = await openCause(dialog, "Listrik beda rekening");
        fireEvent.click(within(reason).getByRole("button", { name: "Nota #879" }));
      };
      beforeEach(() => {
        api.getBelanjaNotas.mockImplementation(async ({ page }) => ({ data: { data: { struks: pages[page] || [], total: 13, page } } }));
      });

      it("opens its detail in Pengeluaran, on whichever page of its day, and leads back to the question", async () => {
        await openInPengeluaran();
        const detail = await screen.findByRole("dialog", { name: "Detail Struk #879 Toko Uji" });
        expect(within(detail).getByText("Listrik")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Pengeluaran" })).toHaveAttribute("aria-current", "page");
        expect(api.getBelanjaNotas.mock.calls.map(([params]) => params)).toEqual([
          { search: "", page: 1, from: "2026-11-10", to: "2026-11-10" },
          { search: "", page: 2, from: "2026-11-10", to: "2026-11-10" },
        ]);
        fireEvent.click(within(detail).getByRole("button", { name: "Tutup" }));
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Kembali ke Gap Rekening" }));
        const dialog = within(await screen.findByRole("dialog", { name: "Pemasukan & Pengeluaran 2026" }));
        expect(dialog.getByRole("heading", { name: "Kenapa Pengeluaran Rek. Penjualan (Mandiri) November 2026 beda?" })).toBeInTheDocument();
        expect(await dialog.findByText("Listrik beda rekening")).toBeInTheDocument();
        // Any menu clicked ends the visit.
        fireEvent.click(screen.getByRole("button", { name: "Pengeluaran" }));
        expect(await screen.findByRole("heading", { name: "Pengeluaran" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Kembali ke Gap Rekening" })).not.toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });

      it("says so when it is no longer there, and shows that day", async () => {
        const left = { ...pages, 2: pages[2].slice(1) };
        api.getBelanjaNotas.mockImplementation(async ({ page }) => ({ data: { data: { struks: left[page], total: 12, page } } }));
        await openInPengeluaran();
        expect(await screen.findByText("Nota #879 tidak ditemukan.")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(screen.getByLabelText("Periode")).toHaveValue("custom");
      });

      it("says the figure agrees once the nota was corrected", async () => {
        await openInPengeluaran();
        const report = matched();
        Object.assign(report.data.data.sources[1].months[0], { spendingTotal: 730000 });
        Object.assign(report.data.data.sources[1].months[0].spending[1], { amount: 130000 });
        api.getPaymentSourceGap.mockResolvedValue(report);
        fireEvent.click(await screen.findByRole("button", { name: "Kembali ke Gap Rekening" }));
        // What is known is shown at once, the figures of now right after.
        const refreshed = await screen.findByRole("dialog", { name: "Pemasukan & Pengeluaran 2026" });
        expect(await within(refreshed).findByRole("heading", { name: "Pengeluaran Rek. Penjualan (Mandiri) November 2026 sudah cocok" })).toBeInTheDocument();
        expect(within(refreshed).queryByText("Belum ketemu penyebabnya.")).not.toBeInTheDocument();
      });
    });

    it("offers no way to copy the sheet's figures into the POS", async () => {
      renderWithProviders(<PaymentGapPage />);
      await screen.findByRole("table", { name: "Gap Rek. Penjualan (Mandiri)" });
      fireEvent.click(screen.getByRole("button", { name: "Cocokkan November 2026" }));
      expect(screen.queryByRole("button", { name: /Pakai (pemasukan|angka) sheet/ })).not.toBeInTheDocument();
    });
  });
});
