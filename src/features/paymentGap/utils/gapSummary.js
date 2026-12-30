// The big modal of Gap Rekening: pemasukan and pengeluaran of a month laid out
// and added up like the SUMMARY tab of the Google Sheet, its figures next to
// those of the POS. sheet: null where the sheet says nothing.
import { gapQuestion, periodView, saldoQuestion } from "./paymentGap";

// As the sheet lists them.
const CATEGORY_ORDER = ["Bahan Baku", "Peralatan", "Perlengkapan", "Operasional", "Promosi"];
const CHANNEL_ORDER = ["tunai", "qris", "shopeefood", "gofood"];
// What the first card of Uang Masuk can show, also in a month without orders.
const SALES_CHANNELS = [
  ["qris", "QRIS"],
  ["shopeefood", "ShopeeFood"],
  ["grabfood", "GrabFood"],
  ["gofood", "GoFood"],
];
const rank = (order, value) => (order.includes(value) ? order.indexOf(value) : order.length);

const sumOf = (rows, field) =>
  rows.some((row) => row[field] === null) ? null : rows.reduce((total, row) => total + row[field], 0);
const withTotal = (lines) => ({
  lines,
  total: { sheet: lines.length ? sumOf(lines, "sheet") : null, pos: sumOf(lines, "pos") },
});

const incomeLines = (row) => {
  const lines = row.income.map((line) => ({
    key: line.key,
    label: line.label,
    sheet: row.sheet ? row.sheet.income[line.key] || 0 : null,
    pos: line.actual ?? line.counted,
    isInSheet: line.key in (row.sheet?.income || {}),
    isTyped: line.actual !== null,
  }));
  const other = row.sheet?.income.lainnya;
  if (other) lines.push({ key: "lainnya", label: "Lainnya", sheet: other, pos: 0, isInSheet: true });
  return lines
    .filter((line) => line.isInSheet || line.pos)
    .sort((a, b) => rank(CHANNEL_ORDER, a.key) - rank(CHANNEL_ORDER, b.key));
};

const spendingLines = (sheet, rows) => {
  const labels = new Set([...Object.keys(sheet || {}), ...rows.map((row) => row.label)]);
  return [...labels]
    .sort((a, b) => rank(CATEGORY_ORDER, a) - rank(CATEGORY_ORDER, b))
    .map((label) => ({
      key: label,
      label,
      sheet: sheet ? sheet[label] || 0 : null,
      pos: rows.filter((row) => row.label === label).reduce((total, row) => total + row.amount, 0),
    }));
};

// One month: { income, spending (all rekening), sources: [{ id, name, ... }], gap: { id, ... } };
// sources: only the rekening something was paid from.
export const monthSummary = (data, month) => {
  const rows = data.sources.map((source) => ({ source, row: source.months.find((item) => item.month === month) }));
  const totals = data.sheet?.months[month];
  const spendingOf = (sheet, list, isTotalFound) => ({ ...withTotal(spendingLines(sheet, list)), isTotalFound: isTotalFound !== false });
  const sales = rows.find(({ source }) => source.role === "sales");

  return {
    income: {
      ...withTotal(rows.flatMap(({ row }) => incomeLines(row)).sort((a, b) => rank(CHANNEL_ORDER, a.key) - rank(CHANNEL_ORDER, b.key))),
      isTotalFound: totals?.isIncomeFound !== false,
    },
    spending: spendingOf(totals?.spending, rows.flatMap(({ row }) => row.spending), totals?.isTotalFound),
    sources: rows
      .map(({ source, row }) => ({
        id: source.id,
        name: source.name,
        ...spendingOf(row.sheet?.spending, row.spending, row.sheet?.isTotalFound),
      }))
      .filter(({ total }) => total.sheet || total.pos),
    gap: sales && {
      id: sales.source.id,
      name: sales.source.name,
      income: withTotal(incomeLines(sales.row)),
      spending: { sheet: sales.row.sheet?.spendingTotal ?? null, pos: sales.row.spendingTotal },
      total: { sheet: sales.row.sheet?.gap ?? null, pos: sales.row.gap },
      ask: gapQuestion(sales.source, sales.row),
    },
  };
};

// A question of Kenapa? about uang keluar, a gap or a saldo with the figures of
// now: a nota can have changed since it was asked.
export const askAgain = (data, question) => {
  const { scope, month, flow } = question;
  if (!scope || scope.type === "income") return question;
  if (scope.type === "gap") {
    const source = data.sources.find(({ id }) => id === scope.source);
    if (flow.label === "Saldo") return saldoQuestion(source, month);
    return gapQuestion(source, source.months.find((row) => row.month === month));
  }
  const { spending, sources } = monthSummary(data, month);
  const card = scope.source === "all" ? spending : sources.find(({ id }) => id === scope.source);
  const total = scope.category ? card?.lines.find(({ key }) => key === scope.category) : card?.total;
  return total ? { ...question, total, figure: total } : question;
};

// What came in through QRIS and each online platform in a period (channels:
// [{ key, label, total }], QRIS first), through the kasir (Tunai), and through
// QRIS and the kasir together: each total { sheet, pos }, sheet null when it has
// nothing for one of the months.
export const salesTotals = (sources, period) => {
  const totalOf = (role, key) => {
    const { rows } = periodView(sources.find((source) => source.role === role), period);
    return withTotal(rows.flatMap(incomeLines).filter((line) => line.key === key)).total;
  };
  const channels = SALES_CHANNELS.map(([key, label]) => ({ key, label, total: totalOf("sales", key) }));
  const cash = totalOf("cash", "tunai");
  return { channels, cash, both: withTotal([channels[0].total, cash]).total };
};

const pair = (rows, field) => ({
  sheet: rows.some((row) => row.sheet) ? rows.reduce((total, row) => total + (row.sheet?.[field] || 0), 0) : null,
  pos: rows.reduce((total, row) => total + row[field], 0),
});

// All months of a year: the gap of Rek. Penjualan, and the cash there should be.
export const yearSummary = (data, year) => {
  const sales = data.sources.find((source) => source.role === "sales");
  const cash = data.sources.find((source) => source.role === "cash");
  const cashRows = periodView(cash, year).rows;
  // Per month, so a total that differs can be followed to its months.
  const byMonth = (field) => cashRows.map((row) => ({ month: row.month, ...pair([row], field) }));
  const rows = periodView(sales, year).rows;
  const channels = rows.flatMap((row) => incomeLines(row));
  const isLatest = cashRows.at(-1)?.month === data.months.at(-1);

  return {
    gap: sales && {
      id: sales.id,
      name: sales.name,
      channels: [...new Map(channels.map((line) => [line.key, line.label])).values()],
      rows: rows.map((row) => ({
        month: row.month,
        income: pair([row], "incomeTotal"),
        spending: pair([row], "spendingTotal"),
        gap: pair([row], "gap"),
        ask: gapQuestion(sales, row),
      })),
      totals: { income: pair(rows, "incomeTotal"), spending: pair(rows, "spendingTotal"), gap: pair(rows, "gap") },
    },
    cash: cash && {
      id: cash.id,
      name: cash.name,
      income: pair(cashRows, "incomeTotal"),
      spending: pair(cashRows, "spendingTotal"),
      expected: pair(cashRows, "gap"),
      months: { income: byMonth("incomeTotal"), spending: byMonth("spendingTotal") },
      actual: {
        sheet: isLatest ? data.sheet?.cash ?? null : null,
        pos: cashRows.at(-1)?.actualBalance ?? null,
      },
    },
  };
};
