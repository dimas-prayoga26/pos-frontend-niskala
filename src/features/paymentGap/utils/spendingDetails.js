// Rincian of Sisa Uang: what the page works out from the barang of a year
// (GET /api/payment-source/gap/spending/:year).
import { formatDay, isSame, notasOf } from "./paymentGap";

const totalOf = (items) => items.reduce((total, item) => total + item.amount, 0);

// { total, groups: [{ category, total, share (%), items }] } of these barang,
// the biggest first. source and month: null for all of them.
export const spendingGroups = (items, { source, month }) => {
  const picked = items.filter(
    (item) => (source === null || item.sourceId === source) && (month === null || item.month === month)
  );
  const total = totalOf(picked);
  const groups = [...new Set(picked.map((item) => item.category))].map((category) => {
    const own = picked.filter((item) => item.category === category).sort((a, b) => b.amount - a.amount);
    return { category, total: totalOf(own), share: total ? Math.round((totalOf(own) / total) * 100) : 0, items: own };
  });
  return { total, groups: groups.sort((a, b) => b.total - a.total) };
};

// Where the rows of a month's tab add up to something else than SUMMARY, which
// the cards show: [{ month, source, category, tab, summary }].
export const outsideSummary = ({ sources, details, source, month }) =>
  details.months
    .filter((row) => row.isReadable && (month === null || row.month === month))
    .flatMap(({ month: key }) =>
      sources
        .filter((option) => option.role && (source === null || option.id === source))
        .flatMap((option) => {
          const summary = option.months.find((row) => row.month === key)?.sheet?.spending;
          if (!summary) return [];
          const { groups } = spendingGroups(details.sheet, { source: option.id, month: key });
          return [...new Set([...groups.map((group) => group.category), ...Object.keys(summary)])]
            .map((category) => ({
              month: key,
              source: option,
              category,
              tab: groups.find((group) => group.category === category)?.total || 0,
              summary: summary[category] || 0,
            }))
            .filter((row) => !isSame(row.tab, row.summary));
        })
    );

const linesLabel = ([first, last]) => `Baris ${first === last ? first : `${first}-${last}`}`;

// A barang as a line of the list. What is only in the POS says so, once its
// month in the sheet could be read.
export const spendingItem = (item, { side, sourceName, isReadable }) => {
  const link = side === "sheet" ? { url: item.url, label: linesLabel([item.line, item.line]) } : item.sheet && { url: item.sheet.url, label: linesLabel(item.sheet.lines) };
  const isMissing = side === "pos" && isReadable && !item.sheet && item.nota;
  return {
    name: item.name,
    when: [item.date && formatDay(item.date), item.store, sourceName].filter(Boolean).join(" · "),
    notas: notasOf([item]),
    link,
    missing: isMissing ? "Tidak ketemu di sheet" : null,
  };
};
