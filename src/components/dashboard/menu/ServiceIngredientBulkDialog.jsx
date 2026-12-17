// Menu Items → "Tambah ke banyak menu": one bahan baku (plastik, box,
// sedotan) into the recipe of many menus, with its Dipakai saat. A menu that
// already has it so is shown but cannot be picked.
import { useMemo, useState } from "react";
import CreatableSelect2 from "../../shared/CreatableSelect2";
import { hasServiceLine } from "./serviceLists";
import ServiceScopeToggle from "./ServiceScopeToggle";

const idOf = (item) => String(item?.id ?? item?._id ?? "");
const categoryIdOf = (item) => String(item?.categoryId ?? item?.category?.id ?? "");

export default function ServiceIngredientBulkDialog({
  menus,
  categories,
  options,
  findItem,
  isSaving = false,
  onClose,
  onSubmit,
}) {
  const [itemKey, setItemKey] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [scope, setScope] = useState("take_away");
  const [categoryId, setCategoryId] = useState("");
  const [picked, setPicked] = useState(() => new Set());

  const stockItemId = itemKey.startsWith("raw:") ? itemKey.slice(4) : "";
  const unit = findItem(itemKey)?.unit || "";
  const usedCategoryIds = useMemo(() => new Set(menus.map(categoryIdOf)), [menus]);
  const shownCategories = categories.filter((category) => usedCategoryIds.has(idOf(category)));
  const shown = menus.filter((menu) => !categoryId || categoryIdOf(menu) === categoryId);
  const isTaken = (menu) => Boolean(stockItemId) && hasServiceLine(menu, stockItemId, scope);
  const selectable = shown.filter((menu) => !isTaken(menu));
  const chosen = menus.filter((menu) => picked.has(idOf(menu)) && !isTaken(menu));
  const allShownPicked = selectable.length > 0 && selectable.every((menu) => picked.has(idOf(menu)));
  const canSubmit = Boolean(stockItemId) && Number(quantity) > 0 && chosen.length > 0 && !isSaving;

  const toggle = (id) =>
    setPicked((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setPicked((current) => {
      const next = new Set(current);
      selectable.forEach((menu) => (allShownPicked ? next.delete(idOf(menu)) : next.add(idOf(menu))));
      return next;
    });

  const chip = (active) =>
    `whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${
      active ? "bg-[#a79981] text-[#101010]" : "bg-[#262626] text-[#ababab]"
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tambah ke banyak menu"
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-lg bg-[#1a1a1a] p-5"
      >
        <h3 className="text-lg font-bold text-[#f5f5f5]">Tambah ke banyak menu</h3>
        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_110px]">
          <CreatableSelect2
            options={options}
            value={itemKey}
            onSelect={(option) => setItemKey(option?.id || "")}
            placeholder="Pilih bahan baku"
            label="Bahan"
            maxResults={5}
          />
          <div className="flex overflow-hidden rounded-lg bg-[#262626]">
            <input
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              type="number"
              min="0"
              step="0.001"
              aria-label="Jumlah"
              className="min-w-0 w-full bg-transparent px-3 py-3 text-sm text-[#f5f5f5] outline-none"
            />
            {unit && <span className="flex items-center pr-3 text-xs font-semibold text-[#ababab]">{unit}</span>}
          </div>
        </div>

        <div className="mt-3">
          <ServiceScopeToggle value={scope} onChange={setScope} />
        </div>

        <div className="mt-3 flex gap-2 overflow-x-auto pb-1 scrollbar-hide" aria-label="Filter kategori">
          <button type="button" className={chip(!categoryId)} aria-pressed={!categoryId} onClick={() => setCategoryId("")}>
            Semua
          </button>
          {shownCategories.map((category) => (
            <button
              key={idOf(category)}
              type="button"
              className={chip(categoryId === idOf(category))}
              aria-pressed={categoryId === idOf(category)}
              onClick={() => setCategoryId(idOf(category))}
            >
              {category.name}
            </button>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm font-semibold text-[#f5f5f5]">
            <input type="checkbox" checked={allShownPicked} onChange={toggleAll} disabled={!selectable.length} />
            Pilih semua
          </label>
          <span className="text-xs text-[#777]">{chosen.length} dipilih</span>
        </div>
        <ul className="mt-2 min-h-[120px] flex-1 space-y-1 overflow-y-auto pr-1">
          {shown.map((menu) => {
            const taken = isTaken(menu);
            return (
              <li key={idOf(menu)}>
                <label
                  className={`flex items-center justify-between gap-2 rounded-md px-2 py-2 text-sm ${
                    taken ? "text-[#5a5a5a]" : "text-[#f5f5f5] hover:bg-[#222]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={!taken && picked.has(idOf(menu))}
                      disabled={taken}
                      onChange={() => toggle(idOf(menu))}
                    />
                    {menu.name}
                  </span>
                  {taken && <span className="text-xs">sudah punya bahan ini</span>}
                </label>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5]">
            Batal
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onSubmit({
                stockItemId: Number(stockItemId),
                quantity: Number(quantity),
                appliesTo: scope,
                menuItemIds: chosen.map((menu) => Number(idOf(menu))),
              })
            }
            className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? "Menyimpan..." : `Tambahkan ke ${chosen.length} menu`}
          </button>
        </div>
      </div>
    </div>
  );
}
