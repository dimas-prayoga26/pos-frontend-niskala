import { describe, expect, it } from "vitest";
import { salesTotals } from "./gapSummary";

const line = (key, counted, actual = null) => ({ key, label: key, counted, actual });
const SOURCES = [
  {
    role: "cash",
    months: [
      { month: "2026-10", income: [line("tunai", 890)], sheet: { income: { tunai: 875 } } },
      { month: "2026-11", income: [line("tunai", 100)], sheet: { income: { tunai: 100 } } },
    ],
  },
  {
    role: "sales",
    months: [
      {
        month: "2026-10",
        income: [line("qris", 9000), line("shopeefood", 3500), line("gofood", 38), line("grabfood", 0)],
        sheet: { income: { qris: 9015, shopeefood: 2400, gofood: 38 } },
      },
      {
        month: "2026-11",
        income: [line("qris", 500), line("shopeefood", 700, 650), line("gofood", 0), line("grabfood", 120)],
        sheet: { income: { qris: 500, shopeefood: 600, gofood: 0 } },
      },
    ],
  },
];

describe("the cards of uang masuk", () => {
  it("have QRIS or an online platform, the kasir, and QRIS and kasir together of a month", () => {
    expect(salesTotals(SOURCES, "2026-10")).toEqual({
      channels: [
        { key: "qris", label: "QRIS", total: { sheet: 9015, pos: 9000 } },
        { key: "shopeefood", label: "ShopeeFood", total: { sheet: 2400, pos: 3500 } },
        // In neither: nothing of the sheet under it.
        { key: "grabfood", label: "GrabFood", total: { sheet: null, pos: 0 } },
        { key: "gofood", label: "GoFood", total: { sheet: 38, pos: 38 } },
      ],
      cash: { sheet: 875, pos: 890 },
      both: { sheet: 9890, pos: 9890 },
    });
  });

  it("add up the months of a year, with the figure an admin typed", () => {
    expect(salesTotals(SOURCES, "2026").channels.map(({ total }) => total)).toEqual([
      { sheet: 9515, pos: 9500 },
      { sheet: 3000, pos: 4150 },
      { sheet: 0, pos: 120 },
      { sheet: 38, pos: 38 },
    ]);
  });
});
