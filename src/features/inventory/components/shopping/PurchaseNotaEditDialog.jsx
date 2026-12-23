import { useEffect, useMemo, useState } from "react";
import CreatableSelect2 from "../../../../shared/ui/CreatableSelect2";
import OptionalTag from "../../../../shared/ui/OptionalTag";
import { RAW_CATEGORY, SUPPLY_CATEGORIES } from "../../utils/purchaseKinds";
import { notaNumbers } from "../../utils/shopping";
import { buttonClass, inputClass } from "./styles";

const kindOf = (nota, item) => item.part?.kind ?? nota.kind;

// The barang Lainnya of the nota whose kategori can change, each once: the
// kategori is the barang's own, so two lines of it change together.
const supplyBarangOf = (nota) => {
  const barang = new Map();
  nota.items
    .filter((item) => kindOf(nota, item) === "supply")
    .forEach((item) => {
      const key = item.supplyItemId ? `barang-${item.supplyItemId}` : `baris-${item.id}`;
      if (!barang.has(key)) {
        barang.set(key, { key, id: item.id, name: item.itemName, category: item.category, isLinked: Boolean(item.supplyItemId) });
      }
    });
  return [...barang.values()];
};

// Ubah Nota: the tanggal, toko, sumber pembayaran and catatan of a posted nota,
// and the kategori of its barang Lainnya (qty and harga are changed from Detail
// Struk). Bahan baku keep theirs: they are stocked apart and count in HPP.
// onSave gets only what changed; the nota of one struk change together on the
// server.
const PurchaseNotaEditDialog = ({ nota, suppliers, paymentSources, onSave, onClose, isSaving }) => {
  const [date, setDate] = useState(nota.date);
  const [supplier, setSupplier] = useState({ id: nota.suplierId, text: nota.supplierName });
  const [paymentSourceId, setPaymentSourceId] = useState(nota.paymentSourceId || "");
  const [note, setNote] = useState(nota.note || "");
  const [categories, setCategories] = useState({});

  useEffect(() => {
    const closeOnEscape = (event) => event.key === "Escape" && !isSaving && onClose();
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isSaving, onClose]);

  const supplierOptions = useMemo(() => {
    const options = suppliers.map(({ id, name }) => ({ id, text: name }));
    return !supplier || options.some((option) => String(option.id) === String(supplier.id)) ? options : [...options, supplier];
  }, [suppliers, supplier]);
  // A source made inactive since stays to be chosen from: it paid this nota.
  const sourceOptions = useMemo(() => {
    const options = paymentSources.map(({ id, name }) => ({ id, text: name }));
    return !nota.paymentSourceId || options.some((option) => option.id === nota.paymentSourceId)
      ? options
      : [...options, { id: nota.paymentSourceId, text: nota.paymentMethod }];
  }, [paymentSources, nota.paymentSourceId, nota.paymentMethod]);

  const supplyBarang = useMemo(() => supplyBarangOf(nota), [nota]);
  const rawNames = nota.items.filter((item) => kindOf(nota, item) === "raw").map((item) => item.itemName);
  const moved = supplyBarang.filter(({ key, category }) => categories[key] && categories[key] !== category);

  const changes = {
    ...(date !== nota.date && { date }),
    ...(supplier?.isNew
      ? { suplierName: supplier.text }
      : supplier && String(supplier.id) !== String(nota.suplierId) && { suplierId: supplier.id }),
    ...(paymentSourceId && String(paymentSourceId) !== String(nota.paymentSourceId) && { paymentSourceId }),
    ...(note.trim() !== (nota.note || "") && { note: note.trim() }),
    ...(moved.length > 0 && { categories: moved.map(({ key, id }) => ({ id, category: categories[key] })) }),
  };
  const canSave = Boolean(date && supplier) && Object.keys(changes).length > 0;
  const submit = (event) => {
    event.preventDefault();
    if (canSave) onSave(changes);
  };

  return (
    <div
      className="fixed inset-0 z-[110] overflow-y-auto bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nota-edit-title"
    >
      <div className="flex min-h-full items-center justify-center p-3">
        <form onSubmit={submit} className="w-full max-w-xl rounded-xl bg-[#1f1f1f] p-5 text-[#f5f5f5] shadow-xl">
          <h2 id="nota-edit-title" className="mb-4 border-b border-[#333] pb-4 text-xl font-bold">
            Ubah Nota {notaNumbers(nota)}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm">Tanggal</span>
              <input
                required
                type="date"
                className={`${inputClass} [color-scheme:dark]`}
                value={date}
                onChange={(event) => setDate(event.target.value)}
                disabled={isSaving}
              />
            </label>
            <div>
              <span className="mb-1 block text-sm">Toko / Sumber</span>
              <CreatableSelect2
                options={supplierOptions}
                value={supplier?.id || ""}
                onSelect={(option) => setSupplier(option?.id ? option : null)}
                onCreate={(name) => ({ id: `new:${name}`, text: name, isNew: true })}
                placeholder="Cari atau buat toko/sumber"
                label="Toko / Sumber"
                disabled={isSaving}
              />
            </div>
            <div>
              <span className="mb-1 block text-sm">Sumber Pembayaran</span>
              <CreatableSelect2
                options={sourceOptions}
                value={paymentSourceId}
                onSelect={(option) => setPaymentSourceId(option?.id || "")}
                placeholder={nota.paymentMethod || "Pilih sumber pembayaran"}
                label="Sumber Pembayaran"
                disabled={isSaving}
              />
            </div>
            <label>
              <span className="mb-1 block text-sm">
                Catatan <OptionalTag />
              </span>
              <input
                type="text"
                maxLength={500}
                className={inputClass}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                disabled={isSaving}
              />
            </label>
          </div>
          {supplyBarang.length + rawNames.length > 0 && (
            <fieldset className="mt-4">
              <legend className="mb-1 text-sm">Kategori</legend>
              <ul className="divide-y divide-[#333] rounded-lg border border-[#444]">
                {supplyBarang.map(({ key, name, category }) => (
                  <li key={key} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0 break-words">{name}</span>
                    <select
                      aria-label={`Kategori ${name}`}
                      className={`${inputClass} !w-40 shrink-0`}
                      value={categories[key] || category}
                      onChange={(event) => setCategories((current) => ({ ...current, [key]: event.target.value }))}
                      disabled={isSaving}
                    >
                      {SUPPLY_CATEGORIES.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  </li>
                ))}
                {rawNames.length > 0 && (
                  <li className="flex items-center justify-between gap-3 px-3 py-2 text-sm text-[#ababab]">
                    <span className="min-w-0 break-words">{rawNames.join(", ")}</span>
                    <span className="w-40 shrink-0 px-3">{RAW_CATEGORY}</span>
                  </li>
                )}
              </ul>
              {moved.some(({ isLinked }) => isLinked) && (
                <p className="mt-1 text-xs text-[#ababab]">Barang yang sama di nota lain ikut berubah.</p>
              )}
            </fieldset>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" onClick={onClose} disabled={isSaving} className="px-4 py-2">
              Batal
            </button>
            <button type="submit" disabled={isSaving || !canSave} className={buttonClass}>
              {isSaving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default PurchaseNotaEditDialog;
