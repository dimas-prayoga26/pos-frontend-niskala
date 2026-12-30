// Gap Rekening: what the page and its dialog work out from the report
// (GET /api/payment-source/gap). A figure typed by an admin (`actual`) counts
// instead of what the POS counted (`counted`).

// "September 2026" for "2026-09".
export const formatMonth = (month) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "UTC", month: "long", year: "numeric" });

// "Juli - Desember 2026" for the months of one year.
export const formatPeriod = (months) => {
  if (!months.length) return "";
  const [first, last] = [months[0], months.at(-1)].map(formatMonth);
  return first === last ? last : `${first.split(" ")[0]} - ${last}`;
};

// "10 Feb" for "2026-02-10".
export const formatDay = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("id-ID", { timeZone: "UTC", day: "numeric", month: "short" });

// The sheet shows whole rupiah: a rupiah of rounding is no difference.
export const isSame = (a, b) => Math.abs(a - b) < 2;

// POS minus sheet, of the figures as shown; null when one of them is missing.
export const offBy = ({ sheet, pos }) =>
  sheet === null || pos === null ? null : isSame(sheet, pos) ? 0 : Math.round(pos) - Math.round(sheet);

// Pengeluaran per kategori, with the ones only the sheet has.
export const spendingLines = (row) => {
  const sheet = row.sheet?.spending || {};
  const labels = new Set([...row.spending.map((line) => line.label), ...Object.keys(sheet).filter((label) => sheet[label])]);
  return [...labels].map((label) => ({
    label,
    amount: row.spending.find((line) => line.label === label)?.amount || 0,
    sheet: row.sheet ? sheet[label] || 0 : null,
  }));
};

// The years the report holds, newest first.
export const yearsOf = (months = []) => [...new Set(months.map((month) => month.slice(0, 4)))].sort().reverse();

// One rekening's rows of a period ("2026" or "2026-12") and their totals.
export const periodView = (source, period) => {
  const rows = (source?.months || []).filter((row) => row.month.startsWith(period));
  const sum = (field) => rows.reduce((total, row) => total + row[field], 0);

  return {
    rows,
    totals: { income: sum("incomeTotal"), spending: sum("spendingTotal"), gap: sum("gap") },
  };
};

// A rekening's saldo at the end of each month: Map { month: { pos, sheet } }.
// That of the sheet is its gaps added up, null from the first month it has
// nothing for. It has a gap only for Uang Tunai and Rek. Penjualan, the two with
// a role: no pemasukan goes elsewhere.
export const saldoOf = (source) => {
  let sheet = source.role ? 0 : null;
  return new Map(
    source.months.map((row) => {
      sheet = sheet === null || !row.sheet ? null : sheet + row.sheet.gap;
      return [row.month, { pos: row.expectedBalance, sheet }];
    })
  );
};

// The rekening's card: its gap up to now, that of the sheet, and the last month
// whose real saldo was typed (null when none was). month: only that month.
export const sourceSummary = (source, month = null) => {
  const rows = month ? source.months.filter((row) => row.month === month) : source.months;
  const lastChecked = rows.filter((row) => row.actualBalance !== null).at(-1) || null;
  if (month) return { gap: rows[0]?.gap || 0, sheetGap: (source.role && rows[0]?.sheet?.gap) ?? null, lastChecked };
  return {
    gap: rows.at(-1)?.expectedBalance || 0,
    sheetGap: [...saldoOf(source).values()].filter((saldo) => saldo.sheet !== null).at(-1)?.sheet ?? null,
    lastChecked,
  };
};

// The rekening whose saldo every month shows: Uang Tunai and Rek. Penjualan,
// and the picked one when it is another.
export const saldoSources = (sources, picked) =>
  sources.filter((source) => source.role || source === picked);

// Uang masuk and uang keluar of these months together: { income, spending },
// each { sheet, pos }; sheet is null when it has nothing for one of them.
const flowOf = (rows) => {
  const sum = (field) => ({
    sheet: rows.every((row) => row.sheet) ? rows.reduce((total, row) => total + row.sheet[field], 0) : null,
    pos: rows.reduce((total, row) => total + row[field], 0),
  });
  return { income: sum("incomeTotal"), spending: sum("spendingTotal") };
};

// "Rek. Penjualan" for "Rek. Penjualan (Mandiri)".
export const shortName = (source) => source.name.replace(/\s*\(.*\)$/, "");

// What Uang Tunai and Rek. Penjualan took in and paid in a period, and both
// together: [{ name, income, spending }], amounts { sheet, pos } as in flowOf.
// The other rekening take in no sales, so they have no part in it.
export const salesFlows = (sources, period) => {
  const flows = sources
    .filter((source) => source.role)
    .map((source) => ({ name: shortName(source), ...flowOf(periodView(source, period).rows) }));
  const add = (field, side) =>
    flows.some((flow) => flow[field][side] === null) ? null : flows.reduce((total, flow) => total + flow[field][side], 0);
  const both = (field) => ({ sheet: add(field, "sheet"), pos: add(field, "pos") });
  return [...flows, { name: "Total", income: both("income"), spending: both("spending") }];
};

// What Kenapa? asks about a gap, and about a saldo: where the months before
// differ too, each with its own question, for a saldo carries them along.
// flow: what came in and went out to get to the figure; gap: { sheet, pos },
// each with its incomeTotal, spendingTotal and gap (sheet: null when it has none).
export const gapQuestion = (source, row) => ({
  title: `Gap ${source.name}`,
  month: row.month,
  scope: { type: "gap", source: source.id },
  total: { sheet: row.sheet?.gap ?? null, pos: row.gap },
  figure: { sheet: row.sheet?.spendingTotal ?? null, pos: row.spendingTotal },
  gap: { sheet: row.sheet, pos: row },
  flow: { label: "Gap", ...flowOf([row]) },
});
export const saldoQuestion = (source, month) => {
  const upTo = source.months.filter((row) => row.month <= month);
  const rows = upTo
    .map((row) => ({ row, ask: gapQuestion(source, row) }))
    .filter(({ ask }) => offBy(ask.total));
  const own = rows.find(({ row }) => row.month === month)?.ask;
  return {
    title: `Saldo ${source.name}`,
    month,
    total: saldoOf(source).get(month),
    flow: { label: "Saldo", since: upTo.length > 1 ? upTo[0].month : null, ...flowOf(upTo) },
    ...(own && { scope: own.scope, figure: own.figure }),
    ...((rows.length > 1 || !own) && {
      months: rows.map(({ row, ask }) => ({ month: row.month, ...ask.total, ask: ask === own ? null : ask })),
    }),
  };
};

// The nota these barang are on, each once: [{ id, category, date }]. Bahan baku
// and barang Lainnya are numbered apart, so the kategori goes with the number.
export const notasOf = (rows) => [
  ...new Map(
    rows
      .filter((row) => row.nota)
      .map(({ nota, category, date }) => [`${category === "Bahan Baku"}|${nota}`, { id: nota, category, date }])
  ).values(),
];

export const toInput = (value) => (value === null || value === undefined ? "" : String(Math.round(value)));

// The month as it would be with what is typed now. income: { key: digits }.
export const previewMonth = (row, { income, balance }) => {
  const incomeTotal = row.income.reduce(
    (total, line) => total + (income[line.key] === "" ? line.counted : Number(income[line.key])),
    0
  );
  const gap = incomeTotal - row.spendingTotal;
  const expectedBalance = row.expectedBalance - row.gap + gap;

  return { incomeTotal, gap, expectedBalance, difference: balance === "" ? null : Number(balance) - expectedBalance };
};

// Only what changed, null for an emptied figure; null when nothing did.
export const changesOf = (row, { income, balance }) => {
  const valueOf = (digits) => (digits === "" ? null : Number(digits));
  const changedIncome = Object.fromEntries(
    row.income
      .filter((line) => income[line.key] !== toInput(line.actual))
      .map((line) => [line.key, valueOf(income[line.key])])
  );
  const changes = {
    ...(Object.keys(changedIncome).length && { income: changedIncome }),
    ...(balance !== toInput(row.actualBalance) && { balance: valueOf(balance) }),
  };
  return Object.keys(changes).length ? changes : null;
};
