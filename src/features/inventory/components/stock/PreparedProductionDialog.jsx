import OptionalTag from "../../../../shared/ui/OptionalTag";
import { useState } from "react";
import { enqueueSnackbar } from "notistack";
import { currency, quantityDisplay } from "../../utils/format";
import {
  getProductionPortions,
  getProductionUsage,
  getStartingPortions,
  getStartingQuantities,
  getUsageCost,
  hasTakaran,
  scaleTakaran,
  toDecimalInput,
} from "../../utils/preparedItems";
import { getJakartaDateKey } from "../../../../shared/lib/dates";

const inputClass =
  "w-full min-w-0 rounded-lg border border-[#555] bg-[#1f1f1f] px-3 py-2 text-[#f5f5f5] outline-none focus:border-[#d6c7ae]";
const boxClass = "mb-3 rounded-lg border border-[#333] bg-[#202020] p-3 text-sm";
const rowClass = "grid grid-cols-[minmax(0,1fr)_120px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_140px_96px]";

const modeButtonClass = (active) =>
  `rounded-md px-4 py-2 text-sm font-bold transition-colors ${
    active ? "bg-[#a79981] text-[#101010]" : "text-[#ababab] hover:bg-[#333] hover:text-white"
  }`;

const MODES = [
  { key: "cook", label: "Catat Masak" },
  { key: "blueprint", label: "Blueprint Resep" },
];

const Suffix = ({ children }) => (
  <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-semibold text-[#ababab]">
    {children}
  </span>
);

const QuantityInput = ({ value, onChange, unit, label }) => (
  <div className="relative">
    <input
      type="text"
      inputMode="decimal"
      value={value ?? ""}
      onChange={onChange}
      aria-label={label}
      className={`${inputClass} ${unit ? "pr-12" : ""}`}
      placeholder="0"
    />
    {unit && <Suffix>{unit}</Suffix>}
  </div>
);

const Summary = ({ items }) => (
  <div className="mb-5 grid gap-2 rounded-lg bg-[#1f1f1f] p-3 text-sm sm:grid-cols-3">
    {items.map(([label, value]) => (
      <div key={label}>
        <span className="block text-[#ababab]">{label}</span>
        <strong className="block text-base">{value}</strong>
      </div>
    ))}
  </div>
);

const toBlueprintForm = (item) => ({
  quantities: Object.fromEntries(
    (item?.components || []).map((component) => [String(component.stockItemId), toDecimalInput(component.quantity)])
  ),
  portions: toDecimalInput(item?.defaultPortions),
});

// A bahan olahan's kitchen dialog, two menus:
// - Catat Masak (the Daily Prep): on which business day (today, or an earlier
//   day not yet closed), how much of each bahan baku was used and how many
//   portions came out. The portions start from what was sold short (stock
//   -10 porsi: 10), else the blueprint's, and the bahan baku from the
//   blueprint scaled to them; changing the portions rescales the bahan, and
//   each stays editable. Without a blueprint they are typed by hand. Its cost
//   per portion goes to that day's notas sold short of stock (HPP pending,
//   Modul 2). Simpan asks once more, since saving takes the bahan baku out of
//   stock (below 0 when short); editing a field cancels that confirmation. A
//   bahan baku short of stock can be bought at once (onRestock).
// - Blueprint Resep: the takaran standar, how much of each bahan baku makes
//   how many portions, saved without cooking (onSaveStandard(payload,
//   { onSuccess })); it gives the HPP standar. Once saved, Catat Masak starts
//   again from it.
const PreparedProductionDialog = ({ item, stockItems, onSave, onSaveStandard, onCancel, onRestock, isSaving }) => {
  const today = getJakartaDateKey();
  const [mode, setMode] = useState("cook");
  // The item with the blueprint Catat Masak scales from (the saved one).
  const [takaranItem, setTakaranItem] = useState(item);
  const [form, setForm] = useState(() => ({
    producedDate: today,
    quantities: getStartingQuantities(item),
    portionQuantity: getStartingPortions(item),
    note: "",
  }));
  const [blueprint, setBlueprint] = useState(() => toBlueprintForm(item));
  const [isConfirming, setIsConfirming] = useState(false);

  const usage = getProductionUsage(item, form.quantities, stockItems);
  const usedItems = usage.filter((used) => used.quantity > 0);
  const totalCost = getUsageCost(usage);
  const portions = getProductionPortions(form.portionQuantity);
  const shortItems = usage.filter((used) => used.isShort);
  const blueprintUsage = getProductionUsage(item, blueprint.quantities, stockItems);
  const blueprintCost = getUsageCost(blueprintUsage);
  const blueprintPortions = getProductionPortions(blueprint.portions);
  const stock = Number(item.stock) || 0;

  const update = (changes) => {
    setForm((current) => ({ ...current, ...changes }));
    setIsConfirming(false);
  };
  const setField = (field) => (event) => update({ [field]: event.target.value });
  const setQuantity = (stockItemId) => (event) =>
    update({ quantities: { ...form.quantities, [String(stockItemId)]: event.target.value } });
  // The bahan follow the portions when there is a blueprint (an empty or
  // unfinished number keeps them).
  const setPortions = (event) => {
    const scaled = scaleTakaran(takaranItem, getProductionPortions(event.target.value));
    update({ portionQuantity: event.target.value, ...(scaled && { quantities: scaled }) });
  };
  const setBlueprintQuantity = (stockItemId) => (event) =>
    setBlueprint((current) => ({
      ...current,
      quantities: { ...current.quantities, [String(stockItemId)]: event.target.value },
    }));
  const switchMode = (next) => {
    setMode(next);
    setIsConfirming(false);
  };

  const handleSaveBlueprint = () => {
    const items = blueprintUsage
      .filter((used) => used.quantity > 0)
      .map((used) => ({ stockItemId: used.stockItemId, quantity: used.quantity }));
    if (!items.length) {
      enqueueSnackbar("Isi takaran bahan baku.", { variant: "error" });
      return;
    }
    if (!(blueprintPortions > 0)) {
      enqueueSnackbar("Isi hasil porsi.", { variant: "error" });
      return;
    }

    onSaveStandard(
      { items, portionQuantity: blueprintPortions },
      {
        // Catat Masak starts again from the saved blueprint.
        onSuccess: () => {
          const quantityById = new Map(items.map((used) => [Number(used.stockItemId), used.quantity]));
          const saved = {
            ...item,
            defaultPortions: blueprintPortions,
            components: (item.components || []).map((component) => ({
              ...component,
              quantity: quantityById.get(Number(component.stockItemId)) || 0,
            })),
          };
          setTakaranItem(saved);
          update({ quantities: getStartingQuantities(saved), portionQuantity: getStartingPortions(saved) });
          setMode("cook");
        },
      }
    );
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (mode === "blueprint") {
      handleSaveBlueprint();
      return;
    }

    if (!usedItems.length) {
      enqueueSnackbar("Isi jumlah bahan baku yang dipakai.", { variant: "error" });
      return;
    }
    if (!(portions > 0)) {
      enqueueSnackbar("Isi jumlah porsi jadi.", { variant: "error" });
      return;
    }
    if (!form.producedDate || form.producedDate > today) {
      enqueueSnackbar("Tanggal masak tidak boleh setelah hari ini.", { variant: "error" });
      return;
    }
    if (!isConfirming) {
      setIsConfirming(true);
      return;
    }

    onSave({
      items: usedItems.map((used) => ({ stockItemId: used.stockItemId, quantity: used.quantity })),
      portionQuantity: portions,
      note: form.note,
      producedDate: form.producedDate,
    });
  };

  const cancelButton = (
    <button
      type="button"
      onClick={onCancel}
      className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold text-[#f5f5f5]"
    >
      Batal
    </button>
  );
  const submitButton = (label) => (
    <button
      type="submit"
      disabled={isSaving}
      className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={handleSubmit}
        aria-label="Form catat masak"
        className="max-h-[92vh] overflow-y-auto rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl"
        style={{ width: "min(94vw, 560px)" }}
      >
        <h3 className="text-lg font-bold">{item.name}</h3>
        <p className={`mt-1 text-sm ${stock < 0 ? "font-semibold text-red-400" : "text-[#ababab]"}`}>
          Stok sekarang: {quantityDisplay(stock, item.unit)}
        </p>

        {onSaveStandard && (
          <div role="group" aria-label="Menu bahan olahan" className="mt-4 flex w-fit gap-1 rounded-lg bg-[#181818] p-1">
            {MODES.map((option) => (
              <button
                key={option.key}
                type="button"
                aria-pressed={mode === option.key}
                onClick={() => switchMode(option.key)}
                className={modeButtonClass(mode === option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}

        {mode === "blueprint" ? (
          <div className="mt-4">
            <div className={boxClass}>
              <span className="mb-2 block font-semibold">Takaran Bahan Baku</span>
              <div className="space-y-2">
                {blueprintUsage.map((used) => (
                  <div key={used.stockItemId} className={rowClass}>
                    <span className="min-w-0">{used.name}</span>
                    <QuantityInput
                      value={blueprint.quantities[String(used.stockItemId)]}
                      onChange={setBlueprintQuantity(used.stockItemId)}
                      unit={used.unit}
                      label={`Takaran ${used.name}`}
                    />
                    <span className="hidden text-right font-semibold sm:block">{currency(used.cost)}</span>
                  </div>
                ))}
              </div>
            </div>

            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-semibold">Hasil ({item.unit})</span>
              <input
                type="text"
                inputMode="decimal"
                value={blueprint.portions}
                onChange={(event) => setBlueprint((current) => ({ ...current, portions: event.target.value }))}
                className={inputClass}
                placeholder="Contoh: 12"
              />
            </label>

            <Summary
              items={[
                ["Hasil", quantityDisplay(blueprintPortions, item.unit)],
                ["Harga Bahan", currency(blueprintCost)],
                [`COGS standar per ${item.unit}`, blueprintPortions > 0 ? currency(blueprintCost / blueprintPortions) : "-"],
              ]}
            />

            <div className="flex justify-end gap-3">
              {cancelButton}
              {submitButton(isSaving ? "Menyimpan..." : "Simpan Blueprint")}
            </div>
          </div>
        ) : (
          <div className="mt-4">
            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-semibold">Tanggal Masak</span>
              <input
                type="date"
                value={form.producedDate}
                max={today}
                onChange={setField("producedDate")}
                className={inputClass}
              />
            </label>

            <div className={boxClass}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-semibold">Bahan Baku Terpakai</span>
                {onRestock && shortItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      onRestock(shortItems.map((used) => ({ stockItemId: used.stockItemId, unit: used.unit })))
                    }
                    className="whitespace-nowrap rounded-md border border-red-400/60 px-3 py-1 text-xs font-bold text-red-300 hover:bg-red-500/10"
                  >
                    Belanja Bahan Kurang
                  </button>
                )}
              </div>
              {onSaveStandard && !hasTakaran(takaranItem) && (
                <p className="mb-2 text-xs text-[#ababab]">
                  Belum ada blueprint resep.{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("blueprint")}
                    className="font-semibold text-[#d6c7ae] underline-offset-2 hover:underline"
                  >
                    Isi Blueprint Resep
                  </button>
                </p>
              )}
              <div className="space-y-2">
                {usage.map((used) => (
                  <div key={used.stockItemId} className={rowClass}>
                    <span className="min-w-0">
                      {used.name}
                      <span className={`block text-xs ${used.isShort ? "font-semibold text-red-400" : "text-[#ababab]"}`}>
                        Stok sekarang: {used.isUnlimited ? "Bebas stok" : quantityDisplay(used.available, used.unit)}
                        {used.isShort && " (stok kurang)"}
                      </span>
                    </span>
                    <QuantityInput
                      value={form.quantities[String(used.stockItemId)]}
                      onChange={setQuantity(used.stockItemId)}
                      unit={used.unit}
                      label={`Jumlah ${used.name}`}
                    />
                    <span className="hidden text-right font-semibold sm:block">{currency(used.cost)}</span>
                  </div>
                ))}
              </div>
            </div>

            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-semibold">Jumlah Porsi Jadi ({item.unit})</span>
              <input
                type="text"
                inputMode="decimal"
                value={form.portionQuantity}
                onChange={setPortions}
                className={inputClass}
                placeholder="Contoh: 80"
              />
            </label>

            <label className="mb-3 block">
              <span className="mb-1 block text-sm font-semibold">Catatan <OptionalTag /></span>
              <input value={form.note} onChange={setField("note")} className={inputClass} placeholder="Opsional" />
            </label>

            <Summary
              items={[
                ["Hasil", quantityDisplay(portions, item.unit)],
                ["Harga Bahan", currency(totalCost)],
                [`COGS per ${item.unit}`, portions > 0 ? currency(totalCost / portions) : "-"],
              ]}
            />

            {isConfirming ? (
              <div className="rounded-lg border border-[#a79981] bg-[#2a2620] p-3 text-sm">
                <p className="font-semibold">Simpan catatan masak?</p>
                <p className="mt-1 text-[#ababab]">
                  Stok bahan baku berkurang:{" "}
                  {usedItems.map((used) => `${used.name} ${quantityDisplay(used.quantity, used.unit)}`).join(", ")}. Stok{" "}
                  {item.name} bertambah {quantityDisplay(portions, item.unit)}.
                </p>
                {shortItems.length > 0 && (
                  <p className="mt-1 text-red-300">
                    Stok {shortItems.map((used) => used.name).join(", ")} jadi minus sampai dibelanjakan.
                  </p>
                )}
                <div className="mt-3 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsConfirming(false)}
                    className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold text-[#f5f5f5]"
                  >
                    Kembali
                  </button>
                  {submitButton(isSaving ? "Menyimpan..." : "Ya, Simpan")}
                </div>
              </div>
            ) : (
              <div className="flex justify-end gap-3">
                {cancelButton}
                {submitButton("Simpan")}
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
};

export default PreparedProductionDialog;
