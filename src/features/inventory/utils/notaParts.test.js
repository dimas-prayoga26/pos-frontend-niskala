import { describe, expect, it } from "vitest";
import { splitNota, sumNotaTotals } from "./notaParts";
import { computeNotaTotals } from "./notaTotals";

const row = (category, unitPrice) => ({ category, unitPrice: String(unitPrice) });
const plain = { shippingCost: 0, discountType: "amount", discountValue: 0, taxPercent: 0 };

describe("splitNota", () => {
  it("keeps a belanja of one kind as one nota with the whole footer", () => {
    const footer = { shippingCost: 5000, discountType: "amount", discountValue: 500, taxPercent: 11 };
    const raw = splitNota([row("Bahan Baku", 90000)], footer);
    expect(raw).toHaveLength(1);
    expect(raw[0]).toMatchObject({ kindKey: "raw", footer, totals: { total: 104345 } });
    expect(splitNota([row("Promosi", 1000), row("Peralatan", 2000)], plain).map((part) => part.kindKey)).toEqual(["supply"]);
  });

  it("shares ongkir and a Rp diskon by value, in whole rupiah and with nothing lost", () => {
    const rows = [row("Bahan Baku", 20000), row("Operasional", 10000), row("Bahan Baku", 0)];
    const footer = { shippingCost: 10000, discountType: "amount", discountValue: 1000, taxPercent: 11 };
    const [supply, raw] = splitNota(rows, footer);
    expect(supply).toMatchObject({ kindKey: "supply", rows: [rows[1]], footer: { shippingCost: 3333, discountValue: 333, taxPercent: 11 } });
    expect(raw).toMatchObject({ kindKey: "raw", rows: [rows[0], rows[2]], footer: { shippingCost: 6667, discountValue: 667, taxPercent: 11 } });
    expect(sumNotaTotals([supply, raw])).toEqual(computeNotaTotals([20000, 10000, 0], footer));
  });

  it("gives both the same % diskon, and caps a Rp diskon at the subtotal", () => {
    const rows = [row("Bahan Baku", 20000), row("Operasional", 10000)];
    const percent = splitNota(rows, { ...plain, discountType: "percent", discountValue: 10 });
    expect(percent.map((part) => part.footer.discountValue)).toEqual([10, 10]);
    expect(sumNotaTotals(percent)).toMatchObject({ discountAmount: 3000, total: 27000 });
    expect(sumNotaTotals(splitNota(rows, { ...plain, discountValue: 99999 }))).toMatchObject({ discountAmount: 30000, total: 0 });
    // Free samples only: the ongkir is halved.
    expect(splitNota([row("Bahan Baku", 0), row("Promosi", 0)], { ...plain, shippingCost: 5001 }).map((part) => part.footer.shippingCost)).toEqual([2501, 2500]);
  });
});
