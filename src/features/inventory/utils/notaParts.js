import { computeNotaTotals } from "./notaTotals";
import { kindKeyOfCategory } from "./purchaseKinds";
import { lineTotal } from "./shopping";

// Bahan baku and barang Lainnya are recorded as separate nota, so a belanja
// holding both is saved in two parts. The barang Lainnya go first: they are the
// ones the server may refuse (a new name that is already taken), and then
// nothing is saved yet.
const PART_ORDER = ["supply", "raw"];
const sum = (values) => values.reduce((total, value) => total + value, 0);

// { kindKey, rows, footer, totals } of each nota to save. Ongkir and a Rp
// diskon are shared by the value of the lines, in whole rupiah and with nothing
// lost; a % diskon and the PPN count the same on both.
export const splitNota = (rows, footer) => {
  const parts = PART_ORDER.map((kindKey) => ({
    kindKey,
    rows: rows.filter((row) => kindKeyOfCategory(row.category) === kindKey),
  })).filter((part) => part.rows.length);
  const withTotals = (part) => ({ ...part, totals: computeNotaTotals(part.rows.map(lineTotal), part.footer) });
  if (parts.length < 2) return parts.map((part) => withTotals({ ...part, footer }));

  const subtotals = parts.map((part) => sum(part.rows.map(lineTotal)));
  const subtotal = sum(subtotals);
  const share = (amount) => {
    const first = Math.round(subtotal ? (amount * subtotals[0]) / subtotal : amount / 2);
    return [first, amount - first];
  };
  const shipping = share(footer.shippingCost);
  const discount = footer.discountType === "percent" ? null : share(Math.min(footer.discountValue, subtotal));
  return parts.map((part, index) =>
    withTotals({
      ...part,
      footer: {
        ...footer,
        shippingCost: shipping[index],
        ...(discount && { discountValue: discount[index] }),
      },
    })
  );
};

// The Ringkasan of the whole belanja: what its parts take from the saldo together.
export const sumNotaTotals = (parts) =>
  parts
    .map((part) => part.totals)
    .reduce((total, part) =>
      Object.fromEntries(Object.keys(total).map((key) => [key, Math.round((total[key] + part[key]) * 100) / 100]))
    );
