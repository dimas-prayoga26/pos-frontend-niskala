import OptionalTag from "../../../../shared/ui/OptionalTag";
import { useMemo, useState } from "react";
import { enqueueSnackbar } from "notistack";
import CreatableSelect2 from "../../../../shared/ui/CreatableSelect2";
import useMerkOptions from "../../hooks/useMerkOptions";
import { UNIT_OPTIONS } from "../../utils/shopping";
import { parseCostInput } from "../../utils/stockItems";
import { areConvertible, convertQuantity, isSameUnit } from "../../utils/units";

const inputClass =
  "w-full rounded-lg border border-[#555] bg-[#1f1f1f] px-3 py-2 text-[#f5f5f5] outline-none focus:border-[#d6c7ae]";
const toggleClass = (active) =>
  `flex-1 rounded-md px-3 py-2 text-sm font-bold transition ${
    active ? "bg-[#a79981] text-[#101010]" : "text-[#ababab] hover:bg-[#333] hover:text-white"
  }`;

// The server refuses a Konversi Satuan above this (stock.repository).
const MAX_UNIT_FACTOR = 1000000;

const toOptions = (names) => names.map((name) => ({ id: name, text: name }));
const uniqueSorted = (names) =>
  [...new Set(names.map((name) => String(name || "").trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "id")
  );
// A minimum for the input: 2 decimals, decimal comma, empty for 0.
const minimumInput = (value) => {
  const rounded = Math.round((Number(value) || 0) * 100) / 100;
  return rounded > 0 ? String(rounded).replace(".", ",") : "";
};
const formatFactor = (value) => Number(value).toLocaleString("id-ID", { maximumFractionDigits: 3 });

// Tambah Bahan on Bahan Baku: only the bahan itself (stok 0, COGS from its
// first Belanja). The name of a hidden bahan brings that bahan back.
// recipeOnly (made for a bahan olahan): always a Bahan Resep.
// With item it is Edit Bahan: stok and COGS stay. A new satuan converts the
// bahan (stok, minimum, COGS, resep); 1 old unit = how many new is asked
// unless the server converts the pair itself (kg and gr). The minimum then
// shows in the new satuan. Merk (optional): one of merks (GET
// /api/shopping/merks, the ones this bahan was bought in first) or a new name,
// which the server creates.
const StockItemDialog = ({
  item = null,
  stockItems,
  merks,
  initialName = "",
  recipeOnly = false,
  onSave,
  onCancel,
  isSaving,
}) => {
  const isEdit = Boolean(item);
  const merkOptions = useMerkOptions(merks);
  const [form, setForm] = useState(() => ({
    name: item?.name ?? initialName,
    merkId: item?.merkId ?? "",
    category: item?.category ?? "",
    unit: item?.unit ?? "gr",
    minimumStock: item ? minimumInput(item.minimumStock) : "",
    isRecipeIngredient: item ? Boolean(item.isRecipeIngredient) : true,
    unitFactor: "",
  }));
  const [minimumTouched, setMinimumTouched] = useState(false);
  // Kategori and satuan typed in the select, kept so the select can show them.
  const [extraCategories, setExtraCategories] = useState([]);
  const [extraUnits, setExtraUnits] = useState([]);
  const categoryOptions = useMemo(
    () => toOptions(uniqueSorted([...stockItems.map((stockItem) => stockItem.category), ...extraCategories])),
    [stockItems, extraCategories]
  );
  const unitOptions = useMemo(() => {
    const extras = uniqueSorted([item?.unit, ...extraUnits]).filter(
      (unit) => !UNIT_OPTIONS.some((option) => isSameUnit(option.id, unit))
    );
    return [...UNIT_OPTIONS, ...toOptions(extras)];
  }, [item?.unit, extraUnits]);
  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const createOption = (setExtra) => async (text) => {
    setExtra((current) => [...current, text]);
    return { id: text, text };
  };

  const unitChanged = isEdit && Boolean(form.unit) && !isSameUnit(form.unit, item.unit);
  const autoConverted = unitChanged && areConvertible(item.unit, form.unit);
  const unitFactor = !unitChanged
    ? 1
    : autoConverted
      ? convertQuantity(1, item.unit, form.unit)
      : parseCostInput(form.unitFactor);
  const isFactorValid = unitFactor > 0 && unitFactor <= MAX_UNIT_FACTOR;
  // Until it is typed over, the saved minimum follows the new satuan.
  const minimumValue =
    unitChanged && !minimumTouched && isFactorValid
      ? minimumInput(Number(item.minimumStock) * unitFactor)
      : form.minimumStock;

  const handleSubmit = (event) => {
    event.preventDefault();

    const name = form.name.trim().replace(/\s+/g, " ");
    const minimumStock = minimumValue.trim() === "" ? 0 : parseCostInput(minimumValue);
    if (!name) {
      enqueueSnackbar("Nama bahan wajib diisi.", { variant: "error" });
      return;
    }
    if (!form.category) {
      enqueueSnackbar("Kategori wajib dipilih.", { variant: "error" });
      return;
    }
    if (!form.unit) {
      enqueueSnackbar("Satuan wajib dipilih.", { variant: "error" });
      return;
    }
    if (!isFactorValid) {
      enqueueSnackbar(`Isi konversi: 1 ${item.unit} = berapa ${form.unit}?`, { variant: "error" });
      return;
    }
    if (!Number.isFinite(minimumStock) || minimumStock < 0) {
      enqueueSnackbar("Minimum stok tidak valid.", { variant: "error" });
      return;
    }

    // { merkId } or { merkName } for a new one; Edit Bahan sends null to clear it.
    const merk = merkOptions.payloadOf(form.merkId);

    if (isEdit) {
      onSave({
        name,
        merkId: null,
        ...merk,
        category: form.category,
        unit: form.unit,
        minimumStock,
        isRecipeIngredient: form.isRecipeIngredient,
        ...(unitChanged && !autoConverted && { unitFactor }),
      });
      return;
    }

    onSave({
      name,
      ...merk,
      category: form.category,
      unit: form.unit,
      stock: 0,
      minimumStock,
      isRecipeIngredient: recipeOnly || form.isRecipeIngredient,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={handleSubmit}
        aria-label={isEdit ? "Form edit bahan" : "Form tambah bahan"}
        className="rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl"
        style={{ width: "min(92vw, 460px)" }}
      >
        <div className="mb-4 border-b border-[#333] pb-3">
          <h3 className="text-lg font-bold">{isEdit ? "Edit Bahan" : "Tambah Bahan"}</h3>
          {!isEdit && <p className="mt-1 text-sm text-[#ababab]">Stok awal 0, diisi lewat Belanja.</p>}
        </div>

        <label className="mb-3 block">
          <span className="mb-1 block text-sm font-semibold">Nama Bahan</span>
          <input
            type="text"
            value={form.name}
            onChange={(event) => setField("name", event.target.value)}
            maxLength={150}
            className={inputClass}
            placeholder="Contoh: Cabe Rawit"
            autoFocus
          />
        </label>

        <div className="mb-3">
          <span className="mb-1 block text-sm font-semibold">Merk <OptionalTag /></span>
          <CreatableSelect2
            options={merkOptions.optionsFor("raw", item?.id || item?._id)}
            value={form.merkId}
            onSelect={(option) => setField("merkId", option?.id || "")}
            onCreate={merkOptions.create}
            placeholder="Cari atau buat merk"
            label="Merk"
            disabled={isSaving}
          />
        </div>

        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-sm font-semibold">Kategori</span>
            <CreatableSelect2
              options={categoryOptions}
              value={form.category}
              onSelect={(option) => setField("category", option?.id || "")}
              onCreate={createOption(setExtraCategories)}
              placeholder="Pilih kategori"
              label="Kategori"
              disabled={isSaving}
            />
          </div>
          <div>
            <span className="mb-1 block text-sm font-semibold">Satuan</span>
            <CreatableSelect2
              options={unitOptions}
              value={form.unit}
              onSelect={(option) => setField("unit", option?.id || "")}
              onCreate={createOption(setExtraUnits)}
              placeholder="Pilih satuan"
              label="Satuan"
              disabled={isSaving}
            />
          </div>
        </div>

        {unitChanged && (
          <div className="mb-3">
            <span className="mb-1 block text-sm font-semibold">Konversi Satuan</span>
            {autoConverted ? (
              <p className="rounded-lg bg-[#1f1f1f] px-3 py-2 text-sm text-[#d6c7ae]">
                1 {item.unit} = {formatFactor(unitFactor)} {form.unit}
              </p>
            ) : (
              <div className="flex items-center gap-2">
                <span className="shrink-0 text-sm">1 {item.unit} =</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={form.unitFactor}
                  onChange={(event) => setField("unitFactor", event.target.value)}
                  className={inputClass}
                  placeholder="0"
                  aria-label={`Isi 1 ${item.unit} dalam ${form.unit}`}
                />
                <span className="shrink-0 text-sm">{form.unit}</span>
              </div>
            )}
          </div>
        )}

        <label className={`${recipeOnly ? "mb-5" : "mb-3"} block`}>
          <span className="mb-1 block text-sm font-semibold">Minimum Stok <OptionalTag /></span>
          <input
            type="text"
            inputMode="decimal"
            value={minimumValue}
            onChange={(event) => {
              setMinimumTouched(true);
              setField("minimumStock", event.target.value);
            }}
            className={inputClass}
            placeholder={`0 ${form.unit}`}
          />
        </label>

        {!recipeOnly && (
          <div className="mb-5">
            <span className="mb-1 block text-sm font-semibold">Bahan Resep</span>
            <div className="flex gap-2 rounded-lg bg-[#1f1f1f] p-1" role="group" aria-label="Bahan Resep">
              {[true, false].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={form.isRecipeIngredient === value}
                  onClick={() => setField("isRecipeIngredient", value)}
                  className={toggleClass(form.isRecipeIngredient === value)}
                >
                  {value ? "Ya" : "Tidak"}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold text-[#f5f5f5]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default StockItemDialog;
