import { createSlice, current } from "@reduxjs/toolkit";
import { pickedBundleChoices } from "./utils/bundleChoices";

const initialState = [];

// order_items.note is VARCHAR(255).
export const ITEM_NOTE_MAX_LENGTH = 255;

// A promo with a discount (discountPercent, 0-100) takes the percent off the
// line, rounded to whole rupiah.
const clampDiscount = (value) => Math.min(Math.max(Number(value) || 0, 0), 100);
const getItemPrice = (item) => {
  const listPrice = item.pricePerQuantity * item.quantity;
  const discountPercent = clampDiscount(item.discountPercent);

  return discountPercent ? Math.round((listPrice * (100 - discountPercent)) / 100) : listPrice;
};
const getAddOnTotal = (item) =>
  (item.addOns || []).reduce((total, addOn) => total + (Number(addOn.price) || 0), 0);
// Bahan olahan swapped on the line (Nasi Daun Jeruk for Nasi Putih) add their
// extra price to every portion, like add-ons.
const getSwapTotal = (item) =>
  (item.ingredientSwaps || []).reduce((total, swap) => total + (Number(swap.extraPrice) || 0), 0);
const getExtrasTotal = (item) => getAddOnTotal(item) + getSwapTotal(item);
// Re-adding an item picks up its current tax and price (e.g. after switching
// between offline and online pricing).
const syncItemBasePrice = (existingItem, nextItem) => {
  existingItem.taxRate = nextItem.taxRate ?? existingItem.taxRate ?? null;

  const nextBasePrice = nextItem.basePrice;
  if (!nextBasePrice || existingItem.basePrice === nextBasePrice) return;

  existingItem.basePrice = nextBasePrice;
  existingItem.originalPrice = nextItem.originalPrice;
  existingItem.pricePerQuantity = nextBasePrice + getExtrasTotal(existingItem);
};

// A line's menu, "<categoryId>-<menuItemId>": its id before any "~" part.
const menuIdOfLine = (line) => String(line.id).split("~")[0];
// Portions split off a line to take a catatan of their own (Pisah):
// "<menu>~p<n>", before a swap's "~swap-<ids>".
const SPLIT_PART = /~p(\d+)/;
const isSplitOrMenuLine = (line, menuId) => line.id === menuId || String(line.id).startsWith(`${menuId}~p`);
const nextSplitLineId = (state, lineId) => {
  const menuId = String(lineId).split("~")[0];
  const used = state
    .filter((line) => menuIdOfLine(line) === menuId)
    .map((line) => Number(SPLIT_PART.exec(String(line.id))?.[1]) || 0);
  const [base, swaps] = String(lineId).split("~swap-");
  const splitId = `${base.replace(SPLIT_PART, "")}~p${Math.max(0, ...used) + 1}`;
  return swaps ? `${splitId}~swap-${swaps}` : splitId;
};
// A portion as the menu card adds it: no catatan, swap or add-on.
const isPlainLine = (line) =>
  !String(line.note || "").trim() && !(line.ingredientSwaps || []).length && !(line.addOns || []).length;

const cartSlice = createSlice({
  name: "cart",
  initialState,
  reducers: {
    addItems: (state, action) => {
      const item = action.payload;
      const quantity = item.quantity || 1;
      const existingItem = state.find((cartItem) => cartItem.id === item.id);

      if (existingItem) {
        syncItemBasePrice(existingItem, item);
        existingItem.quantity += quantity;
        existingItem.price = getItemPrice(existingItem);
        return;
      }

      state.push({
        ...item,
        quantity,
        price: getItemPrice({ ...item, quantity }),
      });
    },

    // The menu card's +: a plain portion, on the menu's line without a
    // catatan, or on a new line when each has its own.
    addMenuPortion: (state, action) => {
      const item = action.payload;
      const quantity = item.quantity || 1;
      const plainLine = state.find((line) => isSplitOrMenuLine(line, item.id) && isPlainLine(line));

      if (plainLine) {
        syncItemBasePrice(plainLine, item);
        plainLine.quantity += quantity;
        plainLine.price = getItemPrice(plainLine);
        return;
      }

      const id = state.some((line) => line.id === item.id) ? nextSplitLineId(state, item.id) : item.id;
      state.push({ ...item, id, quantity, price: getItemPrice({ ...item, quantity }) });
    },

    // Pisah: one portion of a line becomes a line of its own, right below,
    // for a catatan of its own (4 Ayam Geprek, each spiced its own way).
    splitItemPortion: (state, action) => {
      const index = state.findIndex((line) => line.id === action.payload);
      const line = state[index];
      if (!line || line.quantity < 2 || line.loyaltyReward || line.bundleSlots?.length) return;

      line.quantity -= 1;
      line.price = getItemPrice(line);
      const portion = { ...JSON.parse(JSON.stringify(current(line))), id: nextSplitLineId(state, line.id), quantity: 1, note: "" };
      portion.price = getItemPrice(portion);
      state.splice(index + 1, 0, portion);
    },

    decreaseItem: (state, action) => {
      const existingItem = state.find((item) => item.id === action.payload);

      if (!existingItem) return;

      if (existingItem.quantity <= 1) {
        return state.filter((item) => item.id !== action.payload);
      }

      existingItem.quantity -= 1;
      existingItem.price = getItemPrice(existingItem);
    },

    removeItem: (state, action) => {
      return state.filter((item) => item.id !== action.payload);
    },

    setItemQuantity: (state, action) => {
      const { item, quantity } = action.payload;
      const parsedQuantity = Math.max(Number(quantity) || 0, 0);
      const existingItem = state.find((cartItem) => cartItem.id === item.id);

      if (parsedQuantity === 0) {
        return state.filter((cartItem) => cartItem.id !== item.id);
      }

      if (existingItem) {
        syncItemBasePrice(existingItem, item);
        existingItem.quantity = parsedQuantity;
        existingItem.price = getItemPrice(existingItem);
        return;
      }

      state.push({
        ...item,
        quantity: parsedQuantity,
        price: getItemPrice({ ...item, quantity: parsedQuantity }),
      });
    },

    updateItemCustomization: (state, action) => {
      const { id, addOns = [] } = action.payload;
      const existingItem = state.find((item) => item.id === id);

      if (!existingItem) return;

      const basePrice = existingItem.basePrice || existingItem.pricePerQuantity;

      existingItem.basePrice = basePrice;
      existingItem.addOns = addOns;
      existingItem.pricePerQuantity = basePrice + getExtrasTotal(existingItem);
      existingItem.price = getItemPrice(existingItem);
    },

    // Swaps a bahan olahan of a line for one of its options (toSemiItemId
    // empty: back to the menu's own). The line becomes "<menu line>~swap-<ids>",
    // so the menu card keeps adding plain portions and one order can hold
    // both; it joins a line with the same swaps.
    swapIngredient: (state, action) => {
      const { id, fromSemiItemId, toSemiItemId } = action.payload;
      const index = state.findIndex((item) => item.id === id);
      const line = state[index];
      const choice = line?.ingredientChoices?.find(
        (candidate) => Number(candidate.semiItemId) === Number(fromSemiItemId)
      );
      if (!choice) return;

      const option = choice.options.find((candidate) => Number(candidate.semiItemId) === Number(toSemiItemId));
      const swaps = (line.ingredientSwaps || []).filter(
        (swap) => Number(swap.fromSemiItemId) !== Number(fromSemiItemId)
      );
      if (option) {
        swaps.push({
          fromSemiItemId: choice.semiItemId,
          toSemiItemId: option.semiItemId,
          fromName: choice.name,
          toName: option.name,
          extraPrice: Number(option.extraPrice) || 0,
        });
      }

      const baseId = String(line.id).split("~swap-")[0];
      const nextId = swaps.length
        ? `${baseId}~swap-${swaps.map((swap) => swap.toSemiItemId).sort((a, b) => a - b).join(".")}`
        : baseId;
      const basePrice = line.basePrice || line.pricePerQuantity - getExtrasTotal(line);
      const twin = state.find((item) => item.id === nextId && item !== line);

      if (twin) {
        twin.quantity += line.quantity;
        twin.price = getItemPrice(twin);
        if (!twin.note && line.note) twin.note = line.note;
        state.splice(index, 1);
        return;
      }

      line.id = nextId;
      line.ingredientSwaps = swaps;
      line.basePrice = basePrice;
      line.pricePerQuantity = basePrice + getExtrasTotal(line);
      line.price = getItemPrice(line);
    },

    // Catatan of one menu ordered (less sugar, tanpa es), saved on its line
    // (order_items.note).
    setItemNote: (state, action) => {
      const { id, note } = action.payload;
      const line = state.find((item) => item.id === id);

      if (line) line.note = String(note ?? "").slice(0, ITEM_NOTE_MAX_LENGTH);
    },

    // Picks the menu of one portion of a package's choice on a cart line.
    pickBundleChoice: (state, action) => {
      const { id, slotIndex, pickIndex, menuItemId } = action.payload;
      const line = state.find((item) => item.id === id);
      const slot = line?.bundleSlots?.[slotIndex];

      if (!slot || pickIndex < 0 || pickIndex >= slot.picks.length) return;

      slot.picks[pickIndex] = Number(menuItemId) || null;
      line.bundleChoices = pickedBundleChoices(line.bundleSlots);
    },

    // Loyalty reward lines belong to the number they were claimed for: a
    // changed (or cleared) phone takes them out of the cart.
    removeLoyaltyItemsNotFor: (state, action) => {
      const phone = String(action.payload || "").trim();
      const belongs = (item) => !item.loyaltyReward || item.loyaltyReward.phone === phone;
      if (state.every(belongs)) return;
      return state.filter(belongs);
    },

    removeAllItems: () => {
      return [];
    },
  },
});

export const getTotalPrice = (state) =>
  state.cart.reduce((total, item) => total + item.price, 0);
// Rupiah taken off by discount promos (shown only; never counted as income).
export const getTotalDiscount = (state) =>
  state.cart.reduce(
    (total, item) =>
      total + Math.max(item.pricePerQuantity * item.quantity - item.price, 0),
    0
  );
export const {
  addItems,
  addMenuPortion,
  splitItemPortion,
  decreaseItem,
  removeItem,
  setItemQuantity,
  pickBundleChoice,
  setItemNote,
  swapIngredient,
  updateItemCustomization,
  removeLoyaltyItemsNotFor,
  removeAllItems,
} =
  cartSlice.actions;
export default cartSlice.reducer;
