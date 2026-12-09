// Stiker cup: one sticker per portion of a menu whose category has
// printSticker (Pengaturan → Stiker), so each cup can be told apart at the bar.
// A package (Kategori Promo) gets the stickers of its menus.
import { formatJakartaReceiptDateTime } from "../../../shared/lib/dates";
import { getDisplayOrderCode, isCrewOrder } from "../../orders/utils/orderMetrics";

const VARIANT_PATTERN = /^(cold|hot|ice|iced|dingin|panas)$/i;

// "Ice" from a line's variant ("Regular / Ice"), "" when it has none.
const variantOf = (variant) =>
  String(variant ?? "")
    .split("/")
    .map((part) => part.trim())
    .find((part) => VARIANT_PATTERN.test(part)) || "";

const menuIdOf = (value) => Number(value?.sourceMenuItemId || value?.menuItemId) || null;

const isPackage = (menu) =>
  Boolean(menu?.isBundle || menu?.bundleItems?.length || menu?.bundleChoices?.length);

const hasSticker = (menu) => Boolean(menu?.category?.printSticker);

// Dine In / Take Away as the sticker says it. Online orders are taken away;
// an order saved before it was asked shows none.
export const getStickerServiceLabel = (order) => {
  if (order?.orderType === "Online") return "Take Away";
  if (isCrewOrder(order)) return "Crew";
  return order?.serviceType || "";
};

// The cups of one order line: [{ name, variant, quantity }].
const cupsOfLine = (item, menusById) => {
  const quantity = Math.max(Number(item?.quantity) || 0, 0);
  const menu = menusById.get(menuIdOf(item));
  if (!menu || !quantity) return [];

  if (!isPackage(menu)) {
    return hasSticker(menu) ? [{ name: item.name || menu.name, variant: variantOf(item.variant), quantity }] : [];
  }

  // A package: its fixed menus and the menus picked for its choices, per package.
  const components = [
    ...(menu.bundleItems || []).map((line) => ({ menuItemId: line.menuItemId, name: line.name, quantity: line.quantity })),
    ...(item.bundleChoices || []),
  ];
  return components
    .map((component) => ({ component, componentMenu: menusById.get(Number(component.menuItemId)) }))
    .filter(({ componentMenu }) => hasSticker(componentMenu))
    .map(({ component, componentMenu }) => ({
      name: component.name || componentMenu.name,
      variant: "",
      quantity: Math.max(Number(component.quantity) || 0, 0) * quantity,
    }))
    .filter((cup) => cup.quantity > 0);
};

// Every sticker of an order, in the order of its lines. Cups of the same menu
// are numbered together (1/2, 2/2) and say how many there are (2 cup), even
// when they sit on lines with different catatan.
export const buildOrderStickers = (order, menuItems = []) => {
  const menusById = new Map(menuItems.map((menu) => [Number(menu.id ?? menu._id), menu]));
  const cups = (order?.items || []).flatMap((item) =>
    cupsOfLine(item, menusById).map((cup) => ({ ...cup, note: String(item.note || "").trim() }))
  );
  const groupOf = (cup) => `${cup.name}|${cup.variant}`.toLowerCase();
  const totals = new Map();
  cups.forEach((cup) => totals.set(groupOf(cup), (totals.get(groupOf(cup)) || 0) + cup.quantity));

  const orderCode = getDisplayOrderCode(order);
  const shared = {
    orderId: order?.id ?? order?._id,
    customerName: String(order?.customerDetails?.name || "").trim() || "Guest",
    serviceLabel: getStickerServiceLabel(order),
    // "#0085" of 2612-0085: enough to match the receipt.
    orderNumber: `#${String(orderCode).split("-").pop()}`,
    dateText: formatJakartaReceiptDateTime(order?.orderDate || order?.createdAt),
  };
  const numbered = new Map();

  return cups.flatMap((cup) =>
    Array.from({ length: cup.quantity }, () => {
      const group = groupOf(cup);
      const number = (numbered.get(group) || 0) + 1;
      numbered.set(group, number);
      return {
        ...shared,
        key: `${group}#${number}`,
        menuName: cup.name,
        variant: cup.variant,
        note: cup.note,
        number,
        total: totals.get(group),
      };
    })
  );
};

// "2× Es Kopi Susu Ice · 1× Matcha Latte" for a list of an order's stickers.
export const stickersSummary = (stickers = []) => {
  const counts = new Map();
  stickers.forEach((sticker) => {
    const label = [sticker.menuName, sticker.variant].filter(Boolean).join(" ");
    counts.set(label, (counts.get(label) || 0) + 1);
  });
  return [...counts].map(([label, count]) => `${count}× ${label}`).join(" · ");
};
