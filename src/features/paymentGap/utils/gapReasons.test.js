import { describe, expect, it } from "vitest";
import { causesOf } from "./gapReasons";

const SOURCES = [
  { id: 1, name: "Uang Tunai (Kasir)", role: "cash" },
  { id: 2, name: "Rek. Penjualan (Mandiri)", role: "sales" },
];
const line = (key, label, pos, sheet, extra) => ({
  key, label, pos, counted: pos, sheet, fee: 0, orders: 3, isTyped: false, isInSheet: true, until: null, swapped: null,
  doubles: { count: 0, first: [] }, url: "#", ...extra,
});
const groupsIn = (reasons, scope, figure = { sheet: 0, pos: 0 }) =>
  causesOf(
    { income: [], ...reasons, spending: { differences: [], uncounted: [], links: [], ...reasons.spending } },
    scope,
    { figure, sources: SOURCES, monthLabel: "Juli" }
  ).groups;
const causesIn = (...args) => groupsIn(...args).flatMap((group) => group.causes);
const brief = (causes) => causes.map(({ title, note, sheet, pos, amount }) => [title, note, sheet, pos, amount]);

describe("a platform in Kenapa?", () => {
  const shopee = (extra) =>
    causesIn(
      { income: [line("shopeefood", "ShopeeFood", 200000, 125000, { orders: 5, fee: 50000, ...extra })] },
      { type: "income", key: "shopeefood" }
    )[0];

  it("puts its cut in the POS next to that of the sheet", () => {
    const cause = shopee();
    expect(brief([cause])).toEqual([["Potongan ShopeeFood lebih kecil di POS", "Di sheet 50%, di POS 20%", 125000, 200000, 75000]]);
    expect(cause.detail.table.rows).toEqual([
      ["Total 5 order", "-", "Rp 250.000"],
      ["Potongan", "Rp 125.000 (50%)", "Rp 50.000 (20%)"],
      ["Uang masuk", "Rp 125.000", "Rp 200.000"],
    ]);
    expect(cause.detail.notes).toEqual([
      "Potongan di sheet = total order di POS − uang masuk di sheet: Rp 250.000 − Rp 125.000 = Rp 125.000 (50%).",
      "Potongan di POS = yang diisi kasir di tiap order.",
      "Pastikan potongannya di laporan keuangan ShopeeFood.",
    ]);
    expect(shopee({ sheet: 225000 }).title).toBe("Potongan ShopeeFood lebih besar di POS");
  });

  it("does not make up a cut when the sheet has more than all orders, nothing, or the POS has no order", () => {
    expect(brief([shopee({ sheet: 300000 })])).toEqual([
      ["Order ShopeeFood di POS kurang", "Semua order di POS hanya Rp 250.000 sebelum potongan", 300000, 200000, -100000],
    ]);
    expect(shopee({ sheet: 300000 }).detail.notes).toEqual([]);
    expect(shopee({ sheet: 0 }).title).toBe("ShopeeFood belum ada di sheet");
    expect(brief([shopee({ pos: 0, counted: 0, fee: 0, orders: 0 })])).toEqual([
      ["ShopeeFood belum ada di POS", "Tidak ada order bulan ini", 125000, 0, -125000],
    ]);
  });
});

// Tunai 40.000 too high, QRIS 60.000 too low.
const order = (code, amount, why = {}) => ({
  code, date: "2026-07-24", time: "14:52", customer: "Uji", amount, why: { isEarly: false, isExact: false, isOnly: false, twin: null, ...why },
});
const swapIn = (changes, scope = { type: "income", key: "tunai" }) => {
  const swapped = {
    high: "tunai", low: "qris", amount: 40000, over: 40000, short: 60000, firstDay: "2026-07-25", ways: "many",
    leads: [order("A", 25000, { isEarly: true, twin: "B" }), order("D", 5000, { isEarly: true })], others: [order("C", 15000)], ...changes,
  };
  return causesIn(
    { income: [line("tunai", "Tunai", 100000, 60000, { swapped }), line("qris", "QRIS", 100000, 160000, { swapped })] },
    scope
  );
};

describe("tunai and QRIS the wrong way round in Kenapa?", () => {
  it("lays both next to the sheet and lists the orders to look at", () => {
    const [cause] = swapIn({});
    expect(brief([cause])).toEqual([["Tunai lebih, QRIS kurang", "2 order Tunai perlu dicek", 60000, 100000, 40000]]);
    expect(cause.detail.table.rows).toEqual([
      ["Tunai", "Rp 60.000", "Rp 100.000", 40000],
      ["QRIS", "Rp 160.000", "Rp 100.000", -60000],
    ]);
    expect(cause.detail.notes).toEqual([
      "Cari order QRIS yang tercatat Tunai: cocokkan jam dan nominalnya dengan laporan transaksi QRIS.",
    ]);
    // What all of them have is said once.
    expect(cause.detail.orders).toEqual({
      label: "Tunai",
      common: ["sebelum QRIS pertama, 25 Jul"],
      leads: [
        { code: "A", amount: 25000, when: "24 Jul, 14.52 · Uji", marks: ["kembar dengan B"] },
        { code: "D", amount: 5000, when: "24 Jul, 14.52 · Uji", marks: [] },
      ],
      others: [{ code: "C", amount: 15000, when: "24 Jul, 14.52 · Uji", marks: [] }],
    });
  });

  it("says so when no orders add up, or only one set does", () => {
    const none = swapIn({ ways: "none", leads: [] })[0];
    expect(none.note).toBe("1 order Tunai perlu dicek");
    expect(none.detail.notes[0]).toBe("Tidak ada gabungan order yang pas Rp 40.000, jadi bukan hanya salah metode bayar.");
    const one = swapIn({ ways: "one", leads: [order("A", 40000, { isExact: true, isOnly: true })] })[0];
    expect(one.detail.notes[0]).toBe("Hanya satu gabungan order yang pas Rp 40.000.");
    expect(one.detail.orders.common).toEqual(["gabungan yang pas", "nominalnya pas"]);
  });

  it("says what the swap does not explain, and has a line for each of the two in their total", () => {
    const qris = ["QRIS kurang, Tunai lebih", "2 order Tunai perlu dicek, sisa Rp 20.000 belum ketemu", 160000, 100000, -60000];
    const [cause] = swapIn({}, { type: "income", key: "qris" });
    expect(brief([cause])).toEqual([qris]);
    expect(cause.detail.notes.at(-1)).toBe("Untuk sisanya, cek mutasi rekening.");
    expect(brief(swapIn({}, { type: "income" }))).toEqual([
      qris,
      ["Tunai lebih, QRIS kurang", "2 order Tunai perlu dicek", 60000, 100000, 40000],
    ]);
  });
});

describe("the belanja in Kenapa?", () => {
  const item = (name, amount, sourceId, extra) => ({ name, date: "2026-07-10", sourceId, category: "Bahan Baku", amount, ...extra });
  const moved = (name, amount, from, to, number) => ({
    kind: "source",
    effect: [{ sourceId: from, category: "Bahan Baku", amount: -amount }, { sourceId: to, category: "Bahan Baku", amount }],
    sheet: [item(name, amount, from, { line: number })],
    pos: [item(name, amount, to, { nota: number })],
    url: `#${number}`,
  });
  const differences = [
    moved("Udang", 20000, 2, 1, 11),
    moved("Minyak", 50000, 2, 1, 12),
    moved("Beras", 30000, 1, 2, 13),
    // Of this nota only 4.000 is on another rekening; its row in the sheet is the whole.
    {
      ...moved("Kecap", 4000, 2, 1, 16),
      sheet: [item("Bumbu", 9000, 2, { line: 16 })],
    },
    { kind: "sheet", effect: [{ sourceId: 2, category: "Bahan Baku", amount: -7000 }], sheet: [item("Cuka", 9000, 2, { line: 14 }), item("Diskon", -2000, 2, { line: 15 })], pos: [], url: "#14" },
  ];

  it("is one cause for all that differ in the same way, with the figures of both sides adding up to the Selisih", () => {
    // 50.000 less went out than the sheet says.
    const [group] = groupsIn({ spending: { differences } }, { type: "gap", source: 2 }, { sheet: 100000, pos: 50000 });
    expect(group).toMatchObject({ title: "Uang keluar", total: -50000 });
    expect(brief(group.causes)).toEqual([
      ["3 belanja beda rekening", "Di sheet Rek. Penjualan, di POS Uang Tunai", 74000, 0, -74000],
      ["Beras beda rekening", "Di sheet Uang Tunai, di POS Rek. Penjualan", 0, 30000, 30000],
      ["Cuka belum ada di POS", "Hanya tercatat di sheet", 7000, 0, -7000],
      ["Pengeluaran lain belum ketemu penyebabnya", "", null, null, 1000],
    ]);
    expect(group.causes.reduce((sum, cause) => sum + cause.amount, 0)).toBe(-50000);
    expect(group.causes[0].detail.items.slice(0, 2)).toEqual([
      { name: "Minyak", when: "10 Jul", notas: [{ id: 12, category: "Bahan Baku", date: "2026-07-10" }], amount: -50000, link: { url: "#12", label: "Baris 12" } },
      { name: "Udang", when: "10 Jul", notas: [{ id: 11, category: "Bahan Baku", date: "2026-07-10" }], amount: -20000, link: { url: "#11", label: "Baris 11" } },
    ]);
  });

  it("keeps uang masuk and uang keluar of a gap apart, and leaves out the one that does not differ", () => {
    const income = [line("qris", "QRIS", 90000, 100000)];
    const spending = { differences: [differences[0]] };
    const gap = { type: "gap", source: 2 };
    expect(groupsIn({ income, spending }, gap, { sheet: 20000, pos: 0 }).map(({ title, total }) => [title, total])).toEqual([
      ["Uang masuk", -10000],
      ["Uang keluar", -20000],
    ]);
    expect(groupsIn({ income }, gap).map(({ title }) => title)).toEqual(["Uang masuk"]);
  });
});
