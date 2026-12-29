// Gap Rekening → Kenapa?: turns the reasons of a month
// (GET /api/payment-source/gap/reasons/:month) into a short list of causes for
// the figure that was asked about. A scope is that figure: { type: "income",
// key } (no key: all channels), { type: "spending", source, category } (source:
// a rekening's id or "all"; no category: all of them) or { type: "gap", source }.
//
// A cause: { title, note, sheet, pos, amount, detail }: what the sheet and the
// POS have for it and what the POS has more, or less. Those of uang masuk, and
// those of uang keluar, add up to their Selisih. detail, shown on a click, has
// what applies: { notes, table: { head, rows }, orders, items, link }; a number
// in a table is a Selisih.
import { formatSaldo } from "../../../shared/lib/format";
import { formatDay, isSame, offBy } from "./paymentGap";

// What the rounding of prices in the notas can add up to.
const ROUNDING = 100;
const MAX_NAMES = 3;

const unique = (values) => [...new Set(values)];
const percent = (part, whole) => `${Math.round((part / whole) * 100)}%`;
const totalOf = (rows) => rows.reduce((sum, row) => sum + row.amount, 0);
// "Rek. Penjualan" for "Rek. Penjualan (Mandiri)".
const shortName = (name) => name.replace(/\s*\(.*\)$/, "");

// The belanja in rows, without the discount and ongkir of their nota.
const belanjaOf = (rows) => {
  const names = unique(rows.map((row) => row.name));
  const own = names.filter((name) => !/^(diskon|ongkir)/i.test(name));
  return own.length ? own : names;
};
const namesOf = (names) => {
  const more = names.length - MAX_NAMES;
  return names.slice(0, MAX_NAMES).join(", ") + (more > 0 ? ` +${more} lainnya` : "");
};

// "Baris 12", "Baris 344–350".
const linesOf = (rows) => {
  const lines = rows.map((row) => row.line);
  const [first, last] = [Math.min(...lines), Math.max(...lines)];
  return first === last ? `Baris ${first}` : `Baris ${first}–${last}`;
};

const orderList = ({ count, first }) =>
  first.map((order) => `${order.code} (${formatDay(order.date)}, ${formatSaldo(order.amount)})`).join(", ") +
  (count > first.length ? ` +${count - first.length} lainnya` : "");

// The orders to look at: { label, common, leads, others }. What points at an
// order is with the order, or in common when it is the same for all leads.
const ordersToCheck = ({ leads, others, firstDay }, high, low) => {
  const marksOf = (why) =>
    [
      why.isOnly && "gabungan yang pas",
      why.isExact && "nominalnya pas",
      why.isEarly && `sebelum ${low} pertama, ${formatDay(firstDay)}`,
      why.twin && `kembar dengan ${why.twin}`,
    ].filter(Boolean);
  const common = leads.length ? marksOf(leads[0].why).filter((mark) => leads.every(({ why }) => marksOf(why).includes(mark))) : [];
  const toRow = ({ code, date, time, customer, amount, why }) => ({
    code,
    amount,
    when: [`${formatDay(date)}, ${time.replace(":", ".")}`, customer].filter(Boolean).join(" · "),
    marks: marksOf(why).filter((mark) => !common.includes(mark)),
  });
  return { label: high, common, leads: leads.map(toRow), others: others.map(toRow) };
};

// Tunai and QRIS the wrong way round.
const swapDetail = (swapped, high, low) => ({
  table: {
    head: ["Sheet", "POS", "Selisih"],
    rows: [
      [high.label, formatSaldo(high.sheet), formatSaldo(high.counted), swapped.over],
      [low.label, formatSaldo(low.sheet), formatSaldo(low.counted), -swapped.short],
    ],
  },
  notes: [
    swapped.ways === "none" && `Tidak ada gabungan order yang pas ${formatSaldo(swapped.amount)}, jadi bukan hanya salah metode bayar.`,
    swapped.ways === "one" && `Hanya satu gabungan order yang pas ${formatSaldo(swapped.amount)}.`,
    `Cari order ${low.label} yang tercatat ${high.label}: cocokkan jam dan nominalnya dengan laporan transaksi QRIS.`,
  ].filter(Boolean),
  orders: ordersToCheck(swapped, high.label, low.label),
});

// An online platform: the orders less its cut is what came in.
const platformCause = ({ label, orders, fee, counted, sheet, doubles }, figures, link) => {
  const gross = counted + fee;
  const cut = gross - sheet;
  const isCut = sheet > 0 && sheet <= gross;
  const notes = doubles.count ? [`Order kembar: ${orderList(doubles)}.`] : [];
  const table = {
    head: ["Sheet", "POS"],
    rows: [
      [`Total ${orders} order`, "-", formatSaldo(gross)],
      ["Potongan", isCut ? `${formatSaldo(cut)} (${percent(cut, gross)})` : "-", `${formatSaldo(fee)} (${percent(fee, gross)})`],
      ["Uang masuk", formatSaldo(sheet), formatSaldo(counted)],
    ],
  };
  if (isCut) {
    // The sheet has only what came in: its cut is worked out, that of the POS typed.
    const origins = [
      `Potongan di sheet = total order di POS − uang masuk di sheet: ${formatSaldo(gross)} − ${formatSaldo(sheet)} = ${formatSaldo(cut)} (${percent(cut, gross)}).`,
      "Potongan di POS = yang diisi kasir di tiap order.",
    ];
    return {
      title: `Potongan ${label} lebih ${figures.amount > 0 ? "kecil" : "besar"} di POS`,
      note: `Di sheet ${percent(cut, gross)}, di POS ${percent(fee, gross)}`,
      ...figures,
      detail: { table, notes: [...origins, ...notes, `Pastikan potongannya di laporan keuangan ${label}.`], link },
    };
  }
  return sheet > 0
    ? {
        title: `Order ${label} di POS kurang`,
        note: `Semua order di POS hanya ${formatSaldo(gross)} sebelum potongan`,
        ...figures,
        detail: { table, notes, link },
      }
    : { title: `${label} belum ada di sheet`, note: `Di POS ${orders} order`, ...figures, detail: { table, notes, link } };
};

// Why the uang masuk of a channel is not what the sheet says, null when it is.
// allLines: every channel of the month.
const incomeCause = (line, allLines) => {
  const { key, label, orders, counted, sheet, until, swapped, doubles } = line;
  const pos = Math.round(line.pos);
  const amount = pos - sheet;
  if (isSame(amount, 0)) return null;
  const figures = { sheet: line.isInSheet ? sheet : null, pos, amount };
  const link = { url: line.url, label: "Buka di sheet" };
  const because = (title, note, detail) => ({ title, note, ...figures, detail: { ...detail, link } });
  if (line.isTyped) return because(`${label} di POS diisi manual`, `Hitungan dari order: ${formatSaldo(counted)}`);
  if (!line.isInSheet) return because(`${label} tidak ada di SUMMARY`, `Di POS ${orders} order`);
  if (until) {
    const rest = Math.abs(until.pos - sheet);
    return because(
      `${label} di sheet baru sampai ${formatDay(until.date)}`,
      rest < 2 ? "Sampai tanggal itu angkanya sama" : `Sampai tanggal itu bedanya tinggal ${formatSaldo(rest)}`
    );
  }
  const where = key === "qris" ? "mutasi rekening" : "catatan kas";
  if (swapped) {
    const [high, low] = [swapped.high, swapped.low].map((side) => allLines.find((other) => other.key === side));
    const rest = Math.abs(amount) - swapped.amount;
    const isRest = Math.abs(rest) >= ROUNDING;
    const detail = swapDetail(swapped, high, low);
    return because(
      key === high.key ? `${high.label} lebih, ${low.label} kurang` : `${low.label} kurang, ${high.label} lebih`,
      `${swapped.leads.length || swapped.others.length} order ${high.label} perlu dicek` +
        (isRest ? `, sisa ${formatSaldo(rest)} belum ketemu` : ""),
      { ...detail, notes: [...detail.notes, ...(isRest ? [`Untuk sisanya, cek ${where}.`] : [])] }
    );
  }
  if (!orders) return because(`${label} belum ada di POS`, "Tidak ada order bulan ini");
  if (!["tunai", "qris"].includes(key)) return platformCause(line, figures, link);
  return because(`${label} belum ketemu penyebabnya`, `Cek ${where}`, {
    notes: doubles.count ? [`Order kembar: ${orderList(doubles)}.`] : [],
  });
};

const isIn = (scope) => ({ sourceId, category }) =>
  (scope.source === "all" || sourceId === scope.source) && (!scope.category || category === scope.category);

// The belanja that differ in the same way are one cause, each a row of it.
const spendingCauses = (differences, scope, nameOf) => {
  const groups = new Map();
  for (const { kind, effect, sheet, pos, url } of differences) {
    const moved = totalOf(effect.filter(isIn(scope)));
    if (Math.abs(moved) < ROUNDING) continue;
    // What is in one of the two only is what moved: its rows can be a whole
    // nota, with a part that agrees.
    const inSheet = kind === "amount" ? totalOf(sheet.filter(isIn(scope))) : Math.max(-moved, 0);
    const placesOf = (rows) =>
      kind === "source"
        ? unique(rows.map((row) => shortName(nameOf(row.sourceId)))).join(", ")
        : unique(rows.map((row) => row.category)).join(", ");
    const places = ["source", "category"].includes(kind) ? `Di sheet ${placesOf(sheet)}, di POS ${placesOf(pos)}` : null;
    const id = `${kind}|${places}`;
    if (!groups.has(id)) groups.set(id, { kind, places, names: [], items: [], sheet: 0, pos: 0 });
    const names = belanjaOf(pos.length ? pos : sheet);
    const group = groups.get(id);
    group.names.push(...names);
    group.sheet += inSheet;
    group.pos += inSheet + moved;
    const date = (pos[0] || sheet[0])?.date;
    group.items.push({
      name: namesOf(names),
      when: [
        date && formatDay(date),
        pos.length && `nota #${unique(pos.map((row) => row.nota)).join(", #")}`,
        kind === "amount" && `sheet ${formatSaldo(totalOf(sheet))}, POS ${formatSaldo(totalOf(pos))}`,
      ].filter(Boolean).join(" · "),
      amount: moved,
      link: sheet.length ? { url, label: linesOf(sheet) } : null,
    });
  }
  return [...groups.values()].map(({ kind, places, names, items, sheet, pos }) => {
    const what = { source: "beda rekening", category: "beda kategori", amount: "beda jumlah", sheet: "belum ada di POS", pos: "tidak ada di sheet" }[kind];
    return {
      title: `${names.length > 1 ? `${names.length} belanja` : names[0]} ${what}`,
      note: places || { amount: "Barangnya sama, nominalnya beda", sheet: "Hanya tercatat di sheet", pos: "Hanya tercatat di POS" }[kind],
      sheet,
      pos,
      amount: totalOf(items),
      detail: { items: items.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)) },
    };
  });
};

const uncountedCause = ({ category, tab, summary, cell, url, labels, rows }, monthLabel) => ({
  title: `${category} tidak dihitung di SUMMARY`,
  note: `Di tab ${monthLabel} ada ${formatSaldo(tab)}`,
  sheet: summary,
  pos: tab,
  amount: tab - summary,
  detail: {
    notes:
      labels.tab && labels.tab.toLowerCase() !== labels.summary.toLowerCase()
        ? [`Labelnya "${labels.summary}" di SUMMARY, tapi "${labels.tab}" di tab ${monthLabel}.`]
        : [],
    items: rows.map((row) => ({
      name: row.name,
      when: row.date ? formatDay(row.date) : "",
      amount: row.amount,
      link: { url: row.url, label: linesOf([row]) },
    })),
    link: { url, label: `Buka sel ${cell}` },
  },
});

// { groups: [{ title, total, causes }], link: the sheet's table }: first uang
// masuk, then uang keluar, as far as the scope has them and they differ. The
// biggest cause is first and what is still not explained last.
export const causesOf = (reasons, scope, { figure, sources, monthLabel }) => {
  const nameOf = (id) => sources.find((source) => source.id === id)?.name || "Tanpa rekening";
  // Tunai comes in at the one with role "cash", the rest at "sales".
  const role = scope.type === "gap" && sources.find((source) => source.id === scope.source)?.role;
  const isPart = ({ key }) =>
    scope.key ? key === scope.key : scope.type !== "gap" || role === (key === "tunai" ? "cash" : "sales");
  const bySize = (a, b) => Math.abs(b.amount) - Math.abs(a.amount);
  const groups = [];

  if (scope.type !== "spending") {
    const causes = reasons.income.filter(isPart).map((line) => incomeCause(line, reasons.income)).filter(Boolean);
    groups.push({ title: "Uang masuk", total: totalOf(causes), causes: causes.sort(bySize) });
  }
  if (scope.type === "income") return { groups: groups.filter(({ causes }) => causes.length), link: null };

  const { differences, uncounted, links } = reasons.spending;
  const table = scope.source === "all" ? null : scope.source;
  const causes = [
    ...uncounted
      .filter((row) => row.sourceId === table && (!scope.category || row.category === scope.category))
      .map((row) => uncountedCause(row, monthLabel)),
    ...spendingCauses(differences, scope, nameOf),
  ].sort(bySize);
  const total = offBy(figure) ?? totalOf(causes);
  const open = total - totalOf(causes);
  if (Math.abs(open) >= ROUNDING) {
    causes.push({ title: "Pengeluaran lain belum ketemu penyebabnya", note: "", sheet: null, pos: null, amount: open, detail: null });
  }
  groups.push({ title: "Uang keluar", total, causes });
  const url = links.find((row) => row.sourceId === table)?.url;
  return {
    groups: groups.filter((group) => group.causes.length),
    link: url ? { url, label: "Buka tabel di sheet" } : null,
  };
};
