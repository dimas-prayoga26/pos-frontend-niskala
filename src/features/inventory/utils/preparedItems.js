// Bahan olahan (semi items, e.g. Nasi from Beras): previews for the
// forms. They mirror the backend (semi.repository.js), which stores the result.
import { parseCostInput } from "./stockItems";

const roundQuantity = (value) => Math.round((Number(value) || 0) * 10000) / 10000;
const roundPortions = (value) => Math.round((Number(value) || 0) * 100) / 100;
const roundCurrency = (value) => Math.round((Number(value) || 0) * 100) / 100;
// A takaran scaled to other portions, readable in the kitchen (0,833 kg).
const roundScaled = (value) => Math.round((Number(value) || 0) * 1000) / 1000;

const positive = (value) => {
  const number = parseCostInput(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};

// "Beras, Garam": the bahan baku a semi item is cooked from.
export const describeBahan = (components = []) => components.map((component) => component.name).join(", ");

// Portions from one cooking, counted by the kitchen.
export const getProductionPortions = (portionQuantity) => roundPortions(positive(portionQuantity));

// A number as typed in a decimal field ("0,5"); empty for 0 or none.
export const toDecimalInput = (value) => (Number(value) > 0 ? String(Number(value)).replace(".", ",") : "");

// The takaran standar (Blueprint Resep at Catat Masak): bahan baku
// quantities for defaultPortions portions.
export const hasTakaran = (item) =>
  Number(item?.defaultPortions) > 0 && (item?.components || []).some((component) => Number(component.quantity) > 0);

// The takaran scaled to portions (by stockItemId, as typed). null when the
// item has no takaran.
export const scaleTakaran = (item, portions) => {
  const takaranPortions = Number(item?.defaultPortions) || 0;
  const components = item?.components || [];
  if (!hasTakaran(item) || !(portions > 0)) return null;

  return Object.fromEntries(
    components.map((component) => {
      const quantity = Number(component.quantity) || 0;
      return [
        String(component.stockItemId),
        toDecimalInput(portions === takaranPortions ? quantity : roundScaled((quantity / takaranPortions) * portions)),
      ];
    })
  );
};

// Catat Masak starts with the portions sold short (stock below 0: cook what
// was sold, e.g. -10 porsi -> 10), else the takaran's.
export const getStartingPortions = (item) => {
  const stock = Number(item?.stock) || 0;
  return stock < 0 ? toDecimalInput(roundPortions(-stock)) : toDecimalInput(item?.defaultPortions);
};

// ...and the bahan baku for them: the takaran scaled to those portions, or
// with no takaran the quantities the composition has (none: typed by hand).
export const getStartingQuantities = (item) =>
  scaleTakaran(item, getProductionPortions(getStartingPortions(item))) ||
  Object.fromEntries(
    (item?.components || []).map((component) => [String(component.stockItemId), toDecimalInput(component.quantity)])
  );

// Raw items a cooking uses: each bahan of the composition with the quantity
// typed for it (quantities by stockItemId), its cost, its stock now and
// whether it is short.
export const getProductionUsage = (item, quantities = {}, stockItems = []) => {
  const stockById = new Map(stockItems.map((stock) => [Number(stock.id || stock._id), stock]));

  return (item?.components || []).map((component) => {
    const stock = stockById.get(Number(component.stockItemId));
    const quantity = roundQuantity(positive(quantities[String(component.stockItemId)]));
    const unitCost = Number(stock?.averageCost ?? component.unitCost ?? 0);
    const available = Number(stock?.stock ?? 0);

    return {
      ...component,
      quantity,
      unitCost,
      cost: roundCurrency(quantity * unitCost),
      available,
      isUnlimited: Boolean(stock?.isUnlimited),
      isShort: !stock?.isUnlimited && quantity > available,
    };
  });
};

export const getUsageCost = (usage) =>
  roundCurrency(usage.reduce((total, used) => total + used.cost, 0));

// Value lost when quantity portions are thrown away: the exact unit cost
// (stock value / stock), as the backend writes it off.
export const getWasteCost = (item, quantity) => {
  const portions = roundPortions(positive(quantity));
  const stock = Number(item?.stock || 0);
  const stockValue = Number(item?.stockValue || 0);

  return stock > 0 && stockValue > 0
    ? roundCurrency((stockValue * portions) / stock)
    : roundCurrency(portions * Number(item?.averageCost || 0));
};

// Request body for saving a prepared item from the dialog form: its bahan
// baku only. Their takaran standar and portions are set at Catat Masak
// (Simpan Takaran Standar); the unit stays porsi.
export const toPreparedPayload = (form) => ({
  name: form.name.trim(),
  // No minimum: a semi item is HARUS MASAK only when its stock is empty.
  minimumStock: 0,
  resetDaily: Boolean(form.resetDaily),
  components: [...new Set(form.components.map((component) => Number(component.stockItemId) || 0))]
    .filter((stockItemId) => stockItemId > 0)
    .map((stockItemId) => ({ stockItemId })),
});
