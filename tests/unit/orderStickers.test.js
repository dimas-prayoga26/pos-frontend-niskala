import { describe, expect, it } from "vitest";
import { buildOrderStickers, stickersSummary } from "../../src/features/stickers/utils/orderStickers";
import { buildStickerPrintHtml, getStickerSize } from "../../src/features/stickers/utils/stickerPrintHtml";

const drinks = { id: 1, name: "White Coffee", printSticker: true };
const food = { id: 2, name: "Rice Bowl", printSticker: false };
const menuItems = [
  { id: 11, name: "Es Kopi Susu", category: drinks },
  { id: 12, name: "Matcha Latte", category: drinks },
  { id: 21, name: "Rice Bowl Ayam", category: food },
  // A package: a fixed Rice Bowl and Es Kopi Susu, plus a drink picked per package.
  {
    id: 31,
    name: "Paket Hemat",
    isBundle: true,
    category: { id: 3, name: "PROMO", isBundle: true, printSticker: false },
    bundleItems: [
      { menuItemId: 21, name: "Rice Bowl Ayam", quantity: 1 },
      { menuItemId: 11, name: "Es Kopi Susu", quantity: 1 },
    ],
    bundleChoices: [{ categoryId: 1, quantity: 1 }],
  },
];

const order = (extra = {}) => ({
  id: 85,
  orderId: "2612-0085",
  customerDetails: { name: "Budi" },
  orderType: "Offline",
  serviceType: "Take Away",
  orderDate: "2026-12-08 15:16:00",
  items: [],
  ...extra,
});

const line = (sourceMenuItemId, name, quantity, extra = {}) => ({ sourceMenuItemId, name, quantity, ...extra });

describe("Stiker cup of an order", () => {
  it("gives each cup its own sticker, numbered per menu", () => {
    const stickers = buildOrderStickers(
      order({
        items: [
          line(11, "Es Kopi Susu", 2, { note: " less sugar ", variant: "Regular / Ice" }),
          line(21, "Rice Bowl Ayam", 1),
          line(12, "Matcha Latte", 1),
        ],
      }),
      menuItems
    );

    // Food gets none.
    expect(stickers.map((sticker) => [sticker.menuName, sticker.variant, `${sticker.number}/${sticker.total}`])).toEqual([
      ["Es Kopi Susu", "Ice", "1/2"],
      ["Es Kopi Susu", "Ice", "2/2"],
      ["Matcha Latte", "", "1/1"],
    ]);
    expect(stickers[0]).toMatchObject({
      customerName: "Budi",
      serviceLabel: "Take Away",
      orderNumber: "#0085",
      dateText: "08/12/26 15:16",
      note: "less sugar",
    });
    expect(stickers[2].note).toBe("");
    expect(stickersSummary(stickers)).toBe("2× Es Kopi Susu Ice · 1× Matcha Latte");
  });

  it("counts the same menu together across lines with different catatan", () => {
    const stickers = buildOrderStickers(
      order({ items: [line(11, "Es Kopi Susu", 2, { note: "less sugar" }), line(11, "Es Kopi Susu", 1)] }),
      menuItems
    );

    expect(stickers.map((sticker) => [`${sticker.number}/${sticker.total}`, sticker.note])).toEqual([
      ["1/3", "less sugar"],
      ["2/3", "less sugar"],
      ["3/3", ""],
    ]);
  });

  it("prints a package's drinks, fixed and picked, for every package", () => {
    const stickers = buildOrderStickers(
      order({
        items: [line(31, "Paket Hemat", 2, { bundleChoices: [{ menuItemId: 12, name: "Matcha Latte", quantity: 1 }] })],
      }),
      menuItems
    );

    expect(stickersSummary(stickers)).toBe("2× Es Kopi Susu · 2× Matcha Latte");
  });

  it("says Take Away for online orders, Crew for a crew meal, nothing when it was not asked", () => {
    const items = [line(12, "Matcha Latte", 1)];
    const labelOf = (extra) => buildOrderStickers(order({ items, ...extra }), menuItems)[0].serviceLabel;

    expect(labelOf({ orderType: "Online", serviceType: "" })).toBe("Take Away");
    expect(labelOf({ orderType: "Crew", serviceType: "" })).toBe("Crew");
    expect(labelOf({ serviceType: "Dine In" })).toBe("Dine In");
    expect(labelOf({ serviceType: "" })).toBe("");
  });

  it("skips menus no longer on the menu list and an order without drinks", () => {
    expect(buildOrderStickers(order({ items: [line(99, "Menu Lama", 2)] }), menuItems)).toEqual([]);
    expect(buildOrderStickers(order({ items: [line(21, "Rice Bowl Ayam", 1)] }), menuItems)).toEqual([]);
    expect(buildOrderStickers(order({ items: [line(11, "Es Kopi Susu", 1)] }), [])).toEqual([]);
  });
});

describe("Stiker print document", () => {
  const stickers = buildOrderStickers(
    order({ customerDetails: { name: "<Budi & Ani>" }, items: [line(11, "Es Kopi Susu", 2, { note: "tanpa <es>" })] }),
    menuItems
  );

  it("puts one label of the chosen size on each page", () => {
    const html = buildStickerPrintHtml(stickers);
    expect(html).toContain("@page { size: 38mm 19mm; margin: 0; }");
    expect(html.match(/<section class="sticker">/g)).toHaveLength(2);
    expect(html).toContain("2 cup");
    expect(html).toContain("1/2");
    expect(html).toContain("2/2");
    expect(html).not.toContain("@media screen");

    expect(buildStickerPrintHtml(stickers, { size: getStickerSize("19x38") })).toContain("size: 19mm 38mm");
    expect(getStickerSize("nope").id).toBe("38x19");
    expect(buildStickerPrintHtml(stickers, { preview: true })).toContain("@media screen");
  });

  it("escapes what the cashier typed", () => {
    const html = buildStickerPrintHtml(stickers);
    expect(html).toContain("&lt;Budi &amp; Ani&gt;");
    expect(html).toContain("* tanpa &lt;es&gt;");
    expect(html).not.toContain("<Budi");
  });
});
