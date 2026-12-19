import { useEffect, useMemo, useState } from "react";
import CreatableSelect2 from "../../../../shared/ui/CreatableSelect2";
import OptionalTag from "../../../../shared/ui/OptionalTag";
import { notaNumbers } from "../../utils/shopping";
import { buttonClass, inputClass } from "./styles";

// Ubah Nota: the tanggal, toko, sumber pembayaran and catatan of a posted nota
// (its barang are changed from Detail Struk). onSave gets only what changed;
// the nota of one struk change together on the server.
const PurchaseNotaEditDialog = ({ nota, suppliers, paymentSources, onSave, onClose, isSaving }) => {
  const [date, setDate] = useState(nota.date);
  const [supplier, setSupplier] = useState({ id: nota.suplierId, text: nota.supplierName });
  const [paymentSourceId, setPaymentSourceId] = useState(nota.paymentSourceId || "");
  const [note, setNote] = useState(nota.note || "");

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

  const changes = {
    ...(date !== nota.date && { date }),
    ...(supplier?.isNew
      ? { suplierName: supplier.text }
      : supplier && String(supplier.id) !== String(nota.suplierId) && { suplierId: supplier.id }),
    ...(paymentSourceId && String(paymentSourceId) !== String(nota.paymentSourceId) && { paymentSourceId }),
    ...(note.trim() !== (nota.note || "") && { note: note.trim() }),
  };
  const canSave = Boolean(date && supplier) && Object.keys(changes).length > 0;
  const submit = (event) => {
    event.preventDefault();
    if (canSave) onSave(changes);
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nota-edit-title"
    >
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
  );
};

export default PurchaseNotaEditDialog;
