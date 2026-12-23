import { RAW_CATEGORY } from "./purchaseKinds";

const round2 = (value) => Math.round(value * 100) / 100;

// One struk of the Semua history laid out as one nota of PurchaseNotaTable:
// the lines of its nota (bahan baku first), each with its kategori, its own
// units and the nota it opens; their ongkir, diskon and PPN added up, under the
// toko, tanggal and pembuat of its first nota. A belanja saved as two nota
// shares the bukti (each nota got the same photos): the one with the most
// opens from the struk.
export const strukAsNota = (struk) => {
  const [first] = struk.parts;
  const sum = (key) => round2(struk.parts.reduce((total, part) => total + Number(part[key] || 0), 0));
  const linesOf = (part, lines = []) =>
    lines.map((line) => ({
      ...line,
      category: part.kind === "raw" ? RAW_CATEGORY : line.category,
      showUnits: part.kind === "raw",
      part,
    }));
  const receiptsPart = struk.parts.reduce(
    (best, part) => (part.attachments.length > best.attachments.length ? part : best),
    first
  );
  const notes = [...new Set(struk.parts.map((part) => part.note).filter(Boolean))];
  return {
    ...first,
    key: struk.key,
    numbers: struk.parts.map((part) => part.id),
    note: notes.join(" · "),
    items: struk.parts.flatMap((part) => linesOf(part, part.items)),
    deletedItems: struk.parts.flatMap((part) => linesOf(part, part.deletedItems)),
    subtotal: sum("subtotal"),
    shippingCost: sum("shippingCost"),
    // Split from one form, the parts share a % diskon and the PPN.
    discountType: struk.parts.every((part) => part.discountType === "percent") ? "percent" : "amount",
    discountAmount: sum("discountAmount"),
    taxAmount: sum("taxAmount"),
    total: struk.total,
    attachments: receiptsPart.attachments,
    receiptsPart,
  };
};
