import { FiTrash2, FiX } from "react-icons/fi";
import { backendBaseUrl } from "../../../../shared/api/backendUrl";
import CreatableSelect2 from "../../../../shared/ui/CreatableSelect2";
import OptionalTag from "../../../../shared/ui/OptionalTag";
import { currency, formatRupiahInput, signedCurrency } from "../../utils/format";
import { PURCHASE_KINDS, kindKeyOfCategory } from "../../utils/purchaseKinds";
import { MAX_RECEIPTS_PER_PURCHASE } from "../../utils/receiptImages";
import { LINE_NOTE_MAX, lineTotal, unitOptionsFor } from "../../utils/shopping";
import NotaSummary from "./NotaSummary";
import ReceiptPicker from "./ReceiptPicker";
import { buttonClass, inputClass } from "./styles";

const MAX_ROWS = 100;
// The same columns for every line, so a Bahan Baku and a Lainnya line keep their
// Kategori, Harga Total, Catatan and Jumlah under each other: Lainnya has no Merk
// and no Satuan, so its Nama Barang and Qty take those columns. On wide screens
// a line is one row under the column titles; on narrow ones a card with labels.
const LINE_GRID =
  "grid gap-3 sm:grid-cols-2 lg:gap-2 lg:grid-cols-[minmax(120px,1fr)_minmax(160px,1.5fr)_minmax(125px,1.1fr)_minmax(86px,.55fr)_minmax(95px,.75fr)_minmax(105px,.8fr)_minmax(130px,1.2fr)_minmax(85px,.6fr)_36px]";
// A field's label: shown on narrow screens, read out on wide ones (the column title shows it).
const LINE_LABEL = "mb-1 block text-xs text-[#ababab] lg:sr-only";

// "Tambah Belanja" form for every belanja: each line picks its Kategori (Bahan
// Baku or one of Lainnya), then its barang. All state comes from usePurchaseForm.
const PurchaseFormDialog = ({ purchaseForm, onClose }) => {
  const {
    form,
    setForm,
    rows,
    updateRow,
    categoryOptions,
    changeCategory,
    selectItem,
    addRow,
    removeRow,
    saving,
    supplierOptions,
    itemOf,
    itemChoicesOf,
    merkOptionsFor,
    paymentSourceOptions,
    selectedSource,
    totals,
    notaParts,
    canPost,
    editingDraft,
    reset,
    saveDraft,
    receipts,
    savedReceipts,
    receiptLimit,
    preparingReceipts,
    addReceipts,
    removeReceipt,
    removeSavedReceipt,
    createSupplier,
    createItem,
    createMerk,
    submit,
  } = purchaseForm;
  const hasSupply = notaParts.some((part) => part.kindKey === "supply");
  // Which kinds of line the form holds, for the column titles.
  const hasRawLine = rows.some((row) => kindKeyOfCategory(row.category) !== "supply");
  const hasSupplyLine = rows.some((row) => kindKeyOfCategory(row.category) === "supply");
  // Bahan Baku is picked only: a name not in the list is added in Stok Bahan.
  const rawItemNotFound = (term) => ({
    message: term ? `Bahan baku "${term}" tidak ada. Tambah dulu di Stok Bahan.` : "Belum ada bahan baku.",
  });
  // Kasir get sources without saldo (balance null).
  const showsBalance = selectedSource && selectedSource.balance != null;
  const balanceAfter = showsBalance ? selectedSource.balance - totals.total : null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shopping-form-title"
    >
      <form
        onSubmit={submit}
        className="max-h-[92vh] w-full max-w-7xl overflow-y-auto rounded-xl bg-[#1f1f1f] p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="shopping-form-title" className="text-xl font-bold">
              {editingDraft ? `Draft Nota #${editingDraft.id}` : "Tambah Belanja"}
            </h2>
            <p className="mt-1 text-sm text-[#ababab]">
              {hasSupply && <>Pilih &quot;Buat&quot; jika nama barang belum tersedia. </>}Simpan Draft belum mengubah stok dan saldo;
              keduanya berubah saat nota diposting{canPost ? "" : " oleh admin"}.
            </p>
            {editingDraft && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-[#f6d365]">
                Mengubah draft {PURCHASE_KINDS[editingDraft.kind].label.toLowerCase()} #{editingDraft.id}
                {editingDraft.attachments.length > 0 && ` \u00b7 ${editingDraft.attachments.length} bukti tersimpan`}.
                <button
                  type="button"
                  disabled={saving}
                  onClick={reset}
                  className="rounded-md border border-[#f6d365]/40 px-2 py-0.5 text-xs font-semibold hover:bg-[#f6d365]/10"
                >
                  Mulai nota baru
                </button>
              </p>
            )}
          </div>
          <button type="button" disabled={saving} onClick={onClose} aria-label="Tutup form" className="p-2">
            x
          </button>
        </div>
        <fieldset disabled={saving} className="min-w-0">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-[#d6c7ae]">Informasi Nota</h3>
          <div className="grid gap-4 md:grid-cols-3">
            <label>
              <span className="mb-1 block text-sm">Tanggal</span>
              <input
                required
                type="date"
                className={inputClass}
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
              />
            </label>
            <div>
              <span className="mb-1 block text-sm">Toko / Sumber</span>
              <CreatableSelect2
                options={supplierOptions}
                value={form.suplierId}
                onSelect={(option) =>
                  setForm((current) => ({ ...current, suplierId: option?.id || "" }))
                }
                onCreate={createSupplier}
                placeholder="Cari atau buat toko/sumber"
                disabled={saving}
              />
            </div>
            <div>
              <span className="mb-1 block text-sm">Sumber Pembayaran</span>
              <CreatableSelect2
                options={paymentSourceOptions}
                value={form.paymentSourceId}
                onSelect={(option) =>
                  setForm((current) => ({ ...current, paymentSourceId: option?.id || "" }))
                }
                placeholder="Pilih sumber pembayaran"
                label="Sumber Pembayaran"
                disabled={saving}
              />
              {showsBalance ? (
                <p className="mt-1 text-xs text-[#ababab]" data-testid="payment-source-balance">
                  Saldo {signedCurrency(selectedSource.balance)}, setelah belanja{" "}
                  <span className={balanceAfter < 0 ? "font-bold text-red-400" : "font-bold text-[#f5f5f5]"}>
                    {signedCurrency(balanceAfter)}
                  </span>
                </p>
              ) : (
                !selectedSource && (
                  <p className="mt-1 text-xs text-red-300">
                    Belum ada sumber pembayaran aktif. Tambahkan di Pengaturan.
                  </p>
                )
              )}
            </div>
          </div>
          <div className="my-5">
            {/* Wide screens: one line per barang under one row of column titles. */}
            <div
              aria-hidden="true"
              className={`hidden whitespace-nowrap border-b border-[#444] pb-2 text-xs font-semibold uppercase tracking-wide text-[#ababab] lg:grid ${LINE_GRID}`}
            >
              <span>Kategori</span>
              <span className={hasRawLine ? "" : "lg:col-span-2"}>Nama Barang</span>
              {hasRawLine && <span>Merk</span>}
              <span className={hasRawLine ? "" : "lg:col-span-2"}>
                {hasRawLine && hasSupplyLine ? "Gramasi/Qty" : hasRawLine ? "Gramasi" : "Qty"}
              </span>
              {hasRawLine && <span>Satuan</span>}
              <span>Harga Total</span>
              <span>Catatan</span>
              <span className="text-right">Jumlah</span>
              <span />
            </div>
            <div className="space-y-3 lg:space-y-0">
              {rows.map((row, index) => {
                const isSupply = kindKeyOfCategory(row.category) === "supply";
                const { showUnits } = PURCHASE_KINDS[isSupply ? "supply" : "raw"];
                const selectedItem = itemOf(row);

                return (
                  <div
                    key={row.key}
                    data-testid="purchase-line"
                    className={`${LINE_GRID} rounded-lg border border-[#444] p-3 lg:items-center lg:rounded-none lg:border-0 lg:border-b lg:border-[#333] lg:px-0 lg:py-2`}
                  >
                    <div>
                      <span className={LINE_LABEL}>Kategori</span>
                      <CreatableSelect2
                        options={categoryOptions}
                        value={row.category}
                        onSelect={(option) => changeCategory(row, option?.id)}
                        placeholder="Pilih kategori"
                        label={`Kategori barang ${index + 1}`}
                        disabled={saving}
                      />
                    </div>
                    <div className={isSupply ? "lg:col-span-2" : ""}>
                      <span className={LINE_LABEL}>Nama Barang</span>
                      <CreatableSelect2
                        key={isSupply ? "supply" : "raw"}
                        options={itemChoicesOf(row)}
                        value={row.stockItemId}
                        onSelect={(option) => selectItem(row, option)}
                        onCreate={isSupply ? (name) => createItem(name, row.category) : undefined}
                        notFound={isSupply ? undefined : rawItemNotFound}
                        placeholder={isSupply ? "Cari atau buat barang" : "Pilih bahan baku"}
                        disabled={saving}
                      />
                    </div>
                    {/* Barang Lainnya carry no merk. */}
                    {!isSupply && (
                      <div>
                        <span className={LINE_LABEL}>
                          Merk <OptionalTag />
                        </span>
                        <CreatableSelect2
                          options={merkOptionsFor(row.stockItemId)}
                          value={row.merkId}
                          onSelect={(option) => updateRow(row.key, { merkId: option?.id || "" })}
                          onCreate={createMerk}
                          placeholder="Pilih merk"
                          label={`Merk barang ${index + 1}`}
                          disabled={saving}
                        />
                      </div>
                    )}
                    <label className={isSupply ? "lg:col-span-2" : ""}>
                      <span className={LINE_LABEL}>{isSupply ? "Qty" : "Gramasi"}</span>
                      <input
                        required
                        type="text"
                        inputMode="decimal"
                        value={row.quantity}
                        // The bahan's stock unit, which Satuan starts from.
                        title={showUnits && selectedItem?.unit ? `Satuan stok: ${selectedItem.unit}` : undefined}
                        onChange={(event) => updateRow(row.key, { quantity: event.target.value })}
                        className={inputClass}
                      />
                    </label>
                    {/* Barang Lainnya are counted per piece: no unit. */}
                    {showUnits && (
                      <div>
                        <span className={LINE_LABEL}>Satuan</span>
                        {/* Only units that fit the bahan's stock unit: no galon bought in ml. */}
                        <CreatableSelect2
                          options={unitOptionsFor(selectedItem?.unit, row.unit)}
                          value={row.unit}
                          onSelect={(option) => updateRow(row.key, { unit: option?.id || "" })}
                          // Not "Satuan": select2 names its box by the placeholder.
                          placeholder="Pilih"
                          label="Satuan"
                          disabled={saving}
                        />
                      </div>
                    )}
                    <label>
                      <span className={LINE_LABEL}>Harga Total</span>
                      <input
                        required
                        type="text"
                        inputMode="numeric"
                        value={formatRupiahInput(row.unitPrice)}
                        onChange={(event) =>
                          updateRow(row.key, { unitPrice: event.target.value.replace(/\D/g, "") })
                        }
                        className={inputClass}
                      />
                    </label>
                    {/* Named by its aria-label, apart from the nota's Catatan below. */}
                    <div>
                      <span className={LINE_LABEL} aria-hidden="true">
                        Catatan <OptionalTag />
                      </span>
                      <input
                        type="text"
                        maxLength={LINE_NOTE_MAX}
                        value={row.note}
                        aria-label={`Catatan barang ${index + 1}`}
                        onChange={(event) => updateRow(row.key, { note: event.target.value })}
                        className={inputClass}
                      />
                    </div>
                    <div className="lg:text-right">
                      <span className={LINE_LABEL}>Jumlah</span>
                      <p className="py-2 font-bold">{currency(lineTotal(row))}</p>
                    </div>
                    <div className="flex items-end justify-end sm:col-span-2 lg:col-span-1 lg:items-center lg:justify-center">
                      <button
                        type="button"
                        disabled={rows.length === 1}
                        aria-label={`Hapus barang ${index + 1}`}
                        title={rows.length === 1 ? "Minimal satu barang dalam belanja" : "Hapus barang ini"}
                        onClick={() => removeRow(row.key)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-400/30 bg-red-400/10 text-red-300 transition-colors hover:border-red-400/60 hover:bg-red-400/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:cursor-not-allowed disabled:border-[#444] disabled:bg-[#262626] disabled:text-[#777]"
                      >
                        <FiTrash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <button
            type="button"
            disabled={rows.length >= MAX_ROWS}
            onClick={addRow}
            className="mb-4 rounded-lg border border-[#a79981] px-4 py-2 text-sm text-[#d6c7ae]"
          >
            + Tambah Barang
          </button>
        </fieldset>
        <NotaSummary
          form={form}
          setForm={setForm}
          totals={totals}
          sourceName={selectedSource?.name}
          disabled={saving}
        />
        {notaParts.length > 1 && (
          <p className="mt-2 text-xs text-[#f6d365]" data-testid="nota-parts">
            Disimpan sebagai 2 nota:{" "}
            {notaParts
              .map((part) => `${PURCHASE_KINDS[part.kindKey].label} ${currency(part.totals.total)}`)
              .reverse()
              .join(" dan ")}
            . Ongkir, diskon, dan PPN dibagi sesuai nilai barangnya.
          </p>
        )}
        {/* Optional details come last, right above the save buttons. */}
        <fieldset disabled={saving} className="mt-5 min-w-0">
          <label className="block">
            <span className="mb-1 block text-sm">Catatan (opsional)</span>
            <textarea
              className={inputClass}
              maxLength={500}
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
            />
          </label>
          <div className="mt-4">
            <span className="mb-1 block text-sm">Bukti Nota (opsional)</span>
            <p className="mb-2 text-xs text-[#ababab]">
              Foto nota fisik atau kuitansi untuk audit keuangan.
            </p>
            {/* A draft's bukti already on the server, then the new ones to upload. */}
            {savedReceipts.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-3" aria-label="Bukti nota tersimpan">
                {savedReceipts.map((attachment, index) => (
                  <li key={attachment.id} className="relative">
                    <a href={`${backendBaseUrl}${attachment.url}`} target="_blank" rel="noreferrer">
                      <img
                        src={`${backendBaseUrl}${attachment.url}`}
                        alt={`Bukti tersimpan ${index + 1}`}
                        loading="lazy"
                        className="h-24 w-24 rounded-lg border border-[#a79981]/50 bg-[#181818] object-cover"
                      />
                    </a>
                    <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 text-[10px] font-semibold text-[#d6c7ae]">
                      Tersimpan
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => removeSavedReceipt(attachment, index)}
                      aria-label={`Hapus bukti tersimpan ${index + 1}`}
                      className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-red-500 text-white shadow disabled:opacity-50"
                    >
                      <FiX size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <ReceiptPicker
              receipts={receipts}
              onAdd={addReceipts}
              onRemove={removeReceipt}
              max={receiptLimit}
              disabled={saving}
              busy={preparingReceipts}
              hint={
                savedReceipts.length > 0
                  ? `${savedReceipts.length} tersimpan + ${receipts.length} baru, maksimal ${MAX_RECEIPTS_PER_PURCHASE} foto per belanja. JPG, PNG, atau WEBP.`
                  : undefined
              }
            />
          </div>
        </fieldset>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <strong>Total: {currency(totals.total)}</strong>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={saving} onClick={onClose} className="px-4 py-2">
              Tutup
            </button>
            <button
              type="button"
              disabled={saving || preparingReceipts}
              onClick={saveDraft}
              className="rounded-lg border border-[#a79981] px-4 py-2 text-sm font-bold text-[#d6c7ae] hover:bg-[#a79981]/10 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Draft"}
            </button>
            {canPost && (
              <button type="submit" disabled={saving || preparingReceipts} className={buttonClass}>
                {saving ? "Menyimpan..." : "Simpan & Posting"}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export default PurchaseFormDialog;
