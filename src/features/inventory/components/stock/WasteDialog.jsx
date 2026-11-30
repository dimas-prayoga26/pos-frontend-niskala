import OptionalTag from "../../../../shared/ui/OptionalTag";
import { useEffect, useRef, useState } from "react";
import { enqueueSnackbar } from "notistack";
import { currency, quantityDisplay } from "../../utils/format";
import { getOpnameLine, valueChangeDisplay } from "../../utils/opname";
import { getWasteCost } from "../../utils/preparedItems";
import {
  MAX_RECEIPTS_PER_UPLOAD,
  compressReceiptImage,
  createReceipt,
  isImageFile,
  revokeReceipt,
} from "../../utils/receiptImages";
import { parseCostInput } from "../../utils/stockItems";
import ReceiptPicker from "../shopping/ReceiptPicker";

const inputClass =
  "w-full rounded-lg border border-[#555] bg-[#1f1f1f] px-3 py-2 text-[#f5f5f5] outline-none focus:border-[#d6c7ae]";

const modeButtonClass = (active) =>
  `rounded-md px-4 py-2 text-sm font-bold transition-colors ${
    active ? "bg-[#a79981] text-[#101010]" : "text-[#ababab] hover:bg-[#333] hover:text-white"
  }`;

// Reasons staff pick (Modul 3); "Sisa akhir hari" is written by the daily
// recap.
const WASTE_REASONS = ["Basi", "Jatuh", "Gosong", "Expired", "Lainnya"];

const MODES = [
  { key: "waste", label: "Buang" },
  { key: "opname", label: "Stock Opname" },
];

// The selisih of a typed count: kurang (a loss) or lebih, and its value.
const OpnameDifference = ({ line, unit }) => {
  if (!line) return <span className="text-[#ababab]">-</span>;
  if (line.isInvalid) return <span className="text-red-400">Isi angka 0 atau lebih</span>;
  if (line.difference === 0) return <span className="text-[#ababab]">Sama dengan sistem</span>;

  const isShort = line.difference > 0;
  return (
    <strong className={isShort ? "text-red-400" : "text-green-400"}>
      {isShort ? "kurang" : "lebih"} {quantityDisplay(Math.abs(line.difference), unit)} ·{" "}
      {valueChangeDisplay(line.cost)}
    </strong>
  );
};

// Penyesuaian Stok of a bahan baku or bahan olahan, two ways:
// - Buang: what was thrown away leaves the stock and is kept as kerugian at
//   the current cost (Biaya Wastage). Kasir must add a bukti foto (camera or
//   gallery, shrunk like bukti nota); for admins it is optional.
// - Stock Opname: the physical count becomes the stock; the selisih with the
//   system is kept as Selisih Opname. Also for a stock at 0 or below.
const WasteDialog = ({ item, isAdmin, onSave, onCount, onCancel, isSaving, isCounting }) => {
  const systemStock = Number(item.stock || 0);
  const available = Math.max(systemStock, 0);
  const [mode, setMode] = useState(available > 0 ? "waste" : "opname");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState(WASTE_REASONS[0]);
  const [note, setNote] = useState("");
  const [actualStock, setActualStock] = useState("");
  const [countNote, setCountNote] = useState("");
  const [photos, setPhotos] = useState([]);
  const [preparing, setPreparing] = useState(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  useEffect(() => () => photosRef.current.forEach(revokeReceipt), []);

  const amount = parseCostInput(quantity);
  const isWasteValid =
    Number.isFinite(amount) && amount > 0 && amount <= available && (isAdmin || photos.length > 0);
  const opnameLine = getOpnameLine(item, actualStock);
  const isOpnameValid = Boolean(opnameLine && !opnameLine.isInvalid);
  const isBusy = isSaving || isCounting;

  const addPhotos = async (files) => {
    const images = files.filter(isImageFile).slice(0, Math.max(MAX_RECEIPTS_PER_UPLOAD - photosRef.current.length, 0));
    if (images.length < files.length) {
      enqueueSnackbar(`Hanya foto yang dipakai, maksimal ${MAX_RECEIPTS_PER_UPLOAD} foto.`, { variant: "warning" });
    }
    if (!images.length) return;

    setPreparing(true);
    try {
      const prepared = await Promise.all(images.map(compressReceiptImage));
      setPhotos((current) => [...current, ...prepared.map(createReceipt)]);
    } finally {
      setPreparing(false);
    }
  };

  const removePhoto = (key) => {
    photosRef.current.filter((photo) => photo.key === key).forEach(revokeReceipt);
    setPhotos((current) => current.filter((photo) => photo.key !== key));
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isBusy) return;

    if (mode === "opname") {
      if (isOpnameValid) onCount({ actualStock: opnameLine.actualStock, note: countNote.trim() });
      return;
    }
    if (!isWasteValid || preparing) return;
    onSave({ quantity: amount, reason, note: note.trim(), files: photos.map((photo) => photo.file) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <form
        onSubmit={handleSubmit}
        aria-label="Form penyesuaian stok"
        className="max-h-[92vh] overflow-y-auto rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl"
        style={{ width: "min(92vw, 440px)" }}
      >
        <h3 className="text-lg font-bold">Penyesuaian Stok {item.name}</h3>
        <p className="mt-1 text-sm text-[#ababab]">Sisa stok: {quantityDisplay(systemStock, item.unit)}</p>

        <div
          role="group"
          aria-label="Jenis penyesuaian"
          className="mt-4 flex w-fit gap-1 rounded-lg bg-[#181818] p-1"
        >
          {MODES.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={mode === option.key}
              onClick={() => setMode(option.key)}
              className={modeButtonClass(mode === option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {mode === "waste" ? (
          <>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-semibold">Jumlah dibuang ({item.unit})</span>
              <input
                type="text"
                inputMode="decimal"
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                disabled={available <= 0}
                className={`${inputClass} disabled:opacity-50`}
                placeholder="Contoh: 5"
              />
            </label>
            {available <= 0 && (
              <p className="mt-2 text-xs text-red-400">Stok habis, tidak ada yang bisa dibuang.</p>
            )}
            <label className="mt-3 block">
              <span className="mb-1 block text-sm font-semibold">Alasan</span>
              <select
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                aria-label="Alasan"
                className={inputClass}
              >
                {WASTE_REASONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <label className="mt-3 block">
              <span className="mb-1 block text-sm font-semibold">Catatan <OptionalTag /></span>
              <input
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className={inputClass}
                placeholder="Opsional"
              />
            </label>
            <div className="mt-3">
              <span className="mb-1 block text-sm font-semibold">
                Foto bukti{" "}
                {isAdmin ? (
                  <span className="font-normal text-[#ababab]">(opsional)</span>
                ) : (
                  <span className="text-red-400">(wajib)</span>
                )}
              </span>
              <ReceiptPicker
                receipts={photos}
                onAdd={addPhotos}
                onRemove={removePhoto}
                max={MAX_RECEIPTS_PER_UPLOAD}
                disabled={isBusy}
                busy={preparing}
                subject="bukti buang"
              />
            </div>

            <div className="mt-4 flex items-center justify-between rounded-lg bg-[#1f1f1f] p-3 text-sm">
              <span className="text-[#ababab]">Kerugian</span>
              <strong className="text-red-400">{currency(getWasteCost(item, quantity))}</strong>
            </div>
            {Number.isFinite(amount) && amount > available && available > 0 && (
              <p className="mt-2 text-xs text-red-400">
                Lebih dari sisa stok ({quantityDisplay(available, item.unit)}).
              </p>
            )}
          </>
        ) : (
          <>
            <label className="mt-4 block">
              <span className="mb-1 block text-sm font-semibold">Stok fisik ({item.unit})</span>
              <input
                type="text"
                inputMode="decimal"
                value={actualStock}
                onChange={(event) => setActualStock(event.target.value)}
                className={inputClass}
                placeholder="Hasil hitung di gudang"
              />
            </label>
            <label className="mt-3 block">
              <span className="mb-1 block text-sm font-semibold">Catatan <OptionalTag /></span>
              <input
                value={countNote}
                onChange={(event) => setCountNote(event.target.value)}
                className={inputClass}
                placeholder="Opsional"
              />
            </label>

            <div
              aria-label="Selisih"
              className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-[#1f1f1f] p-3 text-sm"
            >
              <span className="text-[#ababab]">Selisih</span>
              <OpnameDifference line={opnameLine} unit={item.unit} />
            </div>
          </>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-[#333] px-4 py-2 text-sm font-semibold text-[#f5f5f5]"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isBusy || (mode === "opname" ? !isOpnameValid : !isWasteValid || preparing)}
            className={`rounded-lg px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-60 ${
              mode === "opname" ? "bg-[#a79981] text-[#101010]" : "bg-red-500 text-white"
            }`}
          >
            {isBusy ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
};

export default WasteDialog;
