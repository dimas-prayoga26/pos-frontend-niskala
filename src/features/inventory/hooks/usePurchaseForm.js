import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { getJakartaDateKey } from "../../../shared/lib/dates";
import { signedCurrency } from "../utils/format";
import { splitNota, sumNotaTotals } from "../utils/notaParts";
import { DEFAULT_TAX_PERCENT, parsePercent } from "../utils/notaTotals";
import {
  BELANJA_HISTORY,
  CATEGORY_OPTIONS,
  PURCHASE_CATEGORIES,
  PURCHASE_KINDS,
  RAW_CATEGORY,
  kindKeyOfCategory,
} from "../utils/purchaseKinds";
import useMerkOptions from "./useMerkOptions";
import {
  MAX_RECEIPTS_PER_PURCHASE,
  MAX_RECEIPTS_PER_UPLOAD,
  compressReceiptImage,
  createReceipt,
  isImageFile,
  revokeReceipt,
} from "../utils/receiptImages";
import {
  blankRow,
  buildPurchasePayload,
  createRequestId,
  isPurchaseFormComplete,
  parseShoppingQuantity,
  purchaseUnitForStockUnit,
} from "../utils/shopping";

const NO_ITEMS = [];

// paymentSourceId "" means the first active source (Kasir (Tunai)). The footer
// (Ringkasan) holds ongkir, Diskon Nota (Rp or %) and PPN.
const initialForm = () => ({
  date: getJakartaDateKey(),
  suplierId: "",
  paymentSourceId: "",
  note: "",
  shippingCost: "",
  discountType: "amount",
  discountValue: "",
  taxEnabled: false,
  taxPercent: String(DEFAULT_TAX_PERCENT),
});

// Merges saved options with names created in the form ("draft:" ids).
const toOptions = (items, extras, toOption) =>
  Array.from(new Map([...items, ...extras].map((item) => [item.id, toOption(item)])).values());

const draftItemId = (name) => `draft:${name.toLowerCase()}`;

const findByName = (options, name) => options.find((item) => item.text.toLowerCase() === name.toLowerCase());
const isNewItem = (itemId) => String(itemId).startsWith("draft:");

// Footer values as the API takes them; PPN only when the supplier charges it.
const footerOf = (form) => ({
  shippingCost: Number(form.shippingCost || 0),
  discountType: form.discountType,
  discountValue: form.discountType === "percent" ? parsePercent(form.discountValue) : Number(form.discountValue || 0),
  taxPercent: form.taxEnabled ? parsePercent(form.taxPercent) : 0,
});

// State of the "Tambah Belanja" form. Each line picks its Kategori first
// (Bahan Baku, or a kategori Lainnya), and bahan baku and barang Lainnya are
// saved as separate nota (splitNota). It lives in the parent so a closed form
// keeps its draft until it is saved or the page reloads. A saved draft nota (Simpan Draft) can be opened again with
// loadDraft; only admins post (Simpan & Posting). initialItems ({ stockItemId,
// unit }): bahan baku the form starts with, one line each. merks: the saved
// merk, offered on every line (useMerkOptions).
const usePurchaseForm = ({
  suppliers,
  merks = NO_ITEMS,
  stockItems,
  supplyItems = NO_ITEMS,
  paymentSources = [],
  canPost = true,
  initialItems = NO_ITEMS,
  onSaved,
}) => {
  const queryClient = useQueryClient();
  const [rawForm, setForm] = useState(initialForm);
  const [rows, setRows] = useState(() =>
    initialItems.length
      ? initialItems.map((item) => ({
          ...blankRow(),
          stockItemId: item.stockItemId,
          unit: purchaseUnitForStockUnit(item.unit),
        }))
      : [blankRow()]
  );
  const [extraItems, setExtraItems] = useState([]);
  const [extraSuppliers, setExtraSuppliers] = useState([]);
  const merk = useMerkOptions(merks);
  const [receipts, setReceipts] = useState([]);
  const [preparingReceipts, setPreparingReceipts] = useState(false);
  // The draft nota being changed: { id, kind, attachments }.
  const [editingDraft, setEditingDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  // Same payload => same requestId, so a retried save cannot add stock twice.
  // One per kind of nota: { raw: { signature, id }, supply: { signature, id } },
  // and belanjaKey, shared by the two nota of a belanja of both kinds (kept
  // when only the rest is saved again), so the history shows one struk.
  const submissions = useRef({});
  const receiptsRef = useRef(receipts);
  receiptsRef.current = receipts;

  // Free the photo previews when the page unmounts.
  useEffect(() => () => receiptsRef.current.forEach(revokeReceipt), []);

  const form = useMemo(
    () => ({
      ...rawForm,
      paymentSourceId: rawForm.paymentSourceId || paymentSources[0]?.id || "",
    }),
    [rawForm, paymentSources]
  );
  const selectedSource = paymentSources.find(
    (source) => String(source.id) === String(form.paymentSourceId)
  );
  // "Rekening Penjualan (Rp 85.000)": each source with its current saldo
  // (kasir get no saldo, so only the name).
  const paymentSourceOptions = useMemo(
    () =>
      paymentSources.map((source) => ({
        id: source.id,
        text: source.balance == null ? source.name : `${source.name} (${signedCurrency(source.balance)})`,
      })),
    [paymentSources]
  );
  // The nota this belanja is saved as: one, or two with bahan baku and barang
  // Lainnya together.
  const notaParts = splitNota(rows, footerOf(form));
  const totals = sumNotaTotals(notaParts);

  const supplierOptions = useMemo(
    () => toOptions(suppliers, extraSuppliers, (item) => ({ id: item.id, text: item.name })),
    [suppliers, extraSuppliers]
  );
  // Every barang by kind of nota, each with its kategori.
  const itemOptions = useMemo(() => {
    const extrasOf = (kindKey) => extraItems.filter((item) => kindKeyOfCategory(item.category) === kindKey);
    const toItem = (item, category) => ({ id: item.id, text: item.name, unit: item.unit, category });
    return {
      raw: toOptions(stockItems, extrasOf("raw"), (item) => toItem(item, RAW_CATEGORY)),
      supply: toOptions(supplyItems, extrasOf("supply"), (item) => toItem(item, item.category || "")),
    };
  }, [stockItems, supplyItems, extraItems]);
  // The Nama Barang list of each kategori. Bahan Baku is picked, never made here
  // (a new bahan is added in Stok Bahan first). A kategori Lainnya lists its
  // own barang and makes a new one from a typed name (createItem).
  const itemChoices = useMemo(() => {
    const choicesOf = (category) =>
      category === RAW_CATEGORY
        ? itemOptions.raw
        : itemOptions.supply.filter((option) => !option.category || option.category === category);
    return Object.fromEntries(PURCHASE_CATEGORIES.map((category) => [category, choicesOf(category)]));
  }, [itemOptions]);
  const itemChoicesOf = (row) => itemChoices[row.category] || itemOptions.supply;
  const itemOf = (row) =>
    itemOptions[kindKeyOfCategory(row.category)].find((item) => String(item.id) === String(row.stockItemId));

  const updateRow = (key, patch) =>
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  // Each kategori has its own barang, so another kategori starts the Nama Barang
  // over; a new name typed under a kategori Lainnya moves along with it.
  const changeCategory = (row, category) => {
    if (!category || category === row.category) return;
    const sameKind = kindKeyOfCategory(category) === kindKeyOfCategory(row.category);
    if (sameKind && isNewItem(row.stockItemId)) {
      setExtraItems((current) => current.map((item) => (item.id === row.stockItemId ? { ...item, category } : item)));
      setRows((current) => current.map((line) => (line.stockItemId === row.stockItemId ? { ...line, category } : line)));
      return;
    }
    updateRow(row.key, {
      category,
      stockItemId: "",
      merkId: "",
      unit: "",
      packSize: "",
      packUnit: "",
      // Gramasi and Qty are not the same count.
      ...(!sameKind && { quantity: "" }),
    });
  };
  // A barang brings its own kategori: one typed under another kategori moves the line there.
  const selectItem = (row, option) =>
    updateRow(row.key, {
      stockItemId: option?.id || "",
      unit: purchaseUnitForStockUnit(option?.unit),
      category: option?.category || row.category,
    });
  const addRow = () => setRows((current) => [...current, blankRow(current[current.length - 1]?.category)]);
  const removeRow = (key) => setRows((current) => current.filter((item) => item.key !== key));

  // Bukti already saved on the draft being changed: shown in the form and
  // counted toward the limit of a belanja (MAX_RECEIPTS_PER_PURCHASE).
  const savedReceipts = editingDraft?.attachments || NO_ITEMS;
  const receiptLimit = Math.max(0, Math.min(MAX_RECEIPTS_PER_UPLOAD, MAX_RECEIPTS_PER_PURCHASE - savedReceipts.length));
  const addReceipts = async (files) => {
    const images = files.filter(isImageFile);
    const room = receiptLimit - receiptsRef.current.length;

    if (images.length < files.length) {
      enqueueSnackbar("Hanya file foto yang bisa dipakai sebagai bukti nota.", { variant: "warning" });
    }
    if (images.length > room) {
      enqueueSnackbar(
        savedReceipts.length
          ? `Maksimal ${MAX_RECEIPTS_PER_PURCHASE} foto bukti per belanja, ${savedReceipts.length} sudah tersimpan.`
          : `Maksimal ${MAX_RECEIPTS_PER_UPLOAD} foto bukti per belanja.`,
        { variant: "warning" }
      );
    }
    if (!images.length || room <= 0) return;

    setPreparingReceipts(true);
    try {
      const prepared = await Promise.all(images.slice(0, room).map(compressReceiptImage));
      setReceipts((current) => [...current, ...prepared.map(createReceipt)].slice(0, receiptLimit));
    } finally {
      setPreparingReceipts(false);
    }
  };
  // Deletes a saved bukti of the draft at once (as from its Bukti dialog).
  const removeSavedReceipt = async (attachment, index) => {
    if (!editingDraft || !window.confirm(`Hapus bukti nota ${index + 1} dari draft #${editingDraft.id}?`)) return;
    try {
      await PURCHASE_KINDS[editingDraft.kind].deleteAttachment(attachment.id);
      setEditingDraft((current) =>
        current && { ...current, attachments: current.attachments.filter((saved) => saved.id !== attachment.id) }
      );
      queryClient.invalidateQueries({ queryKey: ["purchase-drafts"] });
      enqueueSnackbar("Bukti nota dihapus.", { variant: "success" });
    } catch (error) {
      enqueueSnackbar(error?.response?.data?.message || "Gagal menghapus bukti nota.", { variant: "error" });
    }
  };
  const removeReceipt = (key) => {
    receiptsRef.current.filter((receipt) => receipt.key === key).forEach(revokeReceipt);
    setReceipts((current) => current.filter((receipt) => receipt.key !== key));
  };

  const reset = () => {
    setRows([blankRow()]);
    setForm(initialForm());
    setExtraItems([]);
    setExtraSuppliers([]);
    merk.reset();
    receiptsRef.current.forEach(revokeReceipt);
    setReceipts([]);
    setEditingDraft(null);
    submissions.current = {};
  };

  // Opens a saved draft nota in the form; new item names come back as "draft:" options.
  const loadDraft = (draft) => {
    const draftKind = PURCHASE_KINDS[draft.kind] || PURCHASE_KINDS.raw;
    const newNames = draft.items.filter((item) => !item[draftKind.itemIdKey]);
    receiptsRef.current.forEach(revokeReceipt);
    setReceipts([]);
    setExtraSuppliers([]);
    merk.remember(draft.items);
    // A line shows the kategori its barang has now.
    const categoryOf = (item) =>
      draftKind.key === "raw"
        ? RAW_CATEGORY
        : supplyItems.find((saved) => saved.id === item.supplyItemId)?.category || item.category || "";
    setExtraItems(
      newNames.map((item) => ({ id: draftItemId(item.itemName), name: item.itemName, unit: "", category: categoryOf(item) }))
    );
    setForm({
      ...initialForm(),
      date: String(draft.date).slice(0, 10),
      suplierId: draft.suplierId,
      paymentSourceId: draft.paymentSourceId || "",
      note: draft.note || "",
      shippingCost: draft.shippingCost ? String(draft.shippingCost) : "",
      discountType: draft.discountType === "percent" ? "percent" : "amount",
      discountValue: draft.discountValue ? String(draft.discountValue) : "",
      taxEnabled: Number(draft.taxPercent) > 0,
      taxPercent: Number(draft.taxPercent) > 0 ? String(draft.taxPercent) : String(DEFAULT_TAX_PERCENT),
    });
    setRows(
      draft.items.map((item) => ({
        ...blankRow(categoryOf(item)),
        stockItemId: item[draftKind.itemIdKey] || draftItemId(item.itemName),
        merkId: item.merkId || "",
        quantity: String(item.quantity),
        unit: item.unit,
        packSize: item.packSize ? String(item.packSize) : "",
        packUnit: item.packUnit || "",
        unitPrice: String(Math.round(Number(item.total || 0))),
        note: item.note || "",
      }))
    );
    setEditingDraft({ id: draft.id, kind: draftKind.key, attachments: draft.attachments || [] });
    submissions.current = {};
  };

  const createSupplier = (name) => {
    const existing = findByName(supplierOptions, name);
    if (existing) return existing;
    const created = { id: draftItemId(name), name };
    setExtraSuppliers((current) => [...current.filter((item) => item.id !== created.id), created]);
    return { id: created.id, text: name };
  };
  // A name typed under a kategori Lainnya. One that another kategori (or Bahan
  // Baku) already has is that barang: the line moves to its kategori, as a name
  // exists only once. A draft keeps to its own kind of nota.
  const createItem = (name, category) => {
    const kindKey = kindKeyOfCategory(category);
    const existing =
      findByName(itemOptions[kindKey], name) ||
      (!editingDraft && findByName(itemOptions[kindKey === "raw" ? "supply" : "raw"], name));
    if (existing) {
      if (existing.category && existing.category !== category) {
        enqueueSnackbar(`"${existing.text}" sudah ada di kategori ${existing.category}, jadi kategorinya disesuaikan.`, {
          variant: "info",
        });
      }
      return existing;
    }
    const created = { id: draftItemId(name), name, unit: "", category };
    setExtraItems((current) => [...current.filter((item) => item.id !== created.id), created]);
    return { id: created.id, text: name, unit: "", category };
  };

  // Saves one nota of the belanja, then uploads the bukti to it.
  const savePart = async ({ kindKey, rows: lines, footer }, status) => {
    const kind = PURCHASE_KINDS[kindKey];
    const payload = {
      ...buildPurchasePayload(form, lines, {
        extraSuppliers,
        extraItems,
        itemIdKey: kind.itemIdKey,
        merkPayloadOf: merk.payloadOf,
      }),
      ...footer,
      status,
      ...(!editingDraft && submissions.current.belanjaKey && { belanjaKey: submissions.current.belanjaKey }),
    };
    delete payload.taxEnabled;
    const signature = JSON.stringify(payload);

    if (submissions.current[kindKey]?.signature !== signature) {
      submissions.current[kindKey] = { signature, id: createRequestId() };
    }

    const response = editingDraft
      ? await kind.updateDraft({ id: editingDraft.id, ...payload })
      : await kind.save({ ...payload, requestId: submissions.current[kindKey].id });
    const purchaseId = response?.data?.data?.id;
    let receiptsFailed = false;

    if (receipts.length && purchaseId) {
      try {
        await kind.uploadAttachments({ purchaseId, files: receipts.map((receipt) => receipt.file) });
      } catch {
        receiptsFailed = true;
      }
    }
    return { kind, purchaseId, receiptsFailed };
  };

  const save = async (status) => {
    if (lock.current || preparingReceipts) return;
    if (status === "posted" && !canPost) {
      enqueueSnackbar("Hanya admin yang bisa memposting belanja. Simpan sebagai draft.", { variant: "error" });
      return;
    }

    if (!form.paymentSourceId) {
      enqueueSnackbar("Pilih sumber pembayaran. Tambahkan di Pengaturan jika belum ada.", {
        variant: "error",
      });
      return;
    }

    const incomplete = notaParts.find(
      (part) => !isPurchaseFormComplete(form, part.rows, { requireUnit: PURCHASE_KINDS[part.kindKey].showUnits })
    );
    if (incomplete) {
      enqueueSnackbar(
        PURCHASE_KINDS[incomplete.kindKey].showUnits
          ? "Lengkapi toko, barang, gramasi, satuan, dan harga total."
          : "Lengkapi toko, barang, qty, dan harga total.",
        { variant: "error" }
      );
      return;
    }

    const badPack = rows.some((row) => {
      if (!String(row.packSize || "").trim()) return false;
      const packSize = parseShoppingQuantity(row.packSize);
      return !Number.isFinite(packSize) || packSize <= 0;
    });
    if (badPack) {
      enqueueSnackbar("Isi per kemasan harus angka lebih dari 0, mis. 24.", { variant: "error" });
      return;
    }

    if (rows.some((row) => isNewItem(row.stockItemId) && !row.category)) {
      enqueueSnackbar("Pilih kategori untuk barang baru.", { variant: "error" });
      return;
    }

    const footer = footerOf(form);
    if (
      !Number.isFinite(footer.discountValue) ||
      !Number.isFinite(footer.taxPercent) ||
      footer.taxPercent > 100 ||
      (footer.discountType === "percent" && footer.discountValue > 100)
    ) {
      enqueueSnackbar("Diskon % dan PPN harus antara 0 dan 100.", { variant: "error" });
      return;
    }

    if (!editingDraft && notaParts.length > 1 && !submissions.current.belanjaKey) {
      submissions.current.belanjaKey = createRequestId();
    }
    lock.current = true;
    setSaving(true);
    try {
      const saved = [];
      let failure = null;
      try {
        for (const part of notaParts) saved.push(await savePart(part, status));
      } catch (error) {
        failure = error;
      }

      if (saved.length) {
        await Promise.all(
          [
            ...saved.flatMap(({ kind }) => [kind.stockKey, kind.historyKey]),
            BELANJA_HISTORY.historyKey,
            "purchase-drafts",
            "purchase-summary",
            "shopping-suppliers",
            "shopping-merks",
            "payment-sources",
            "payment-source-mutations",
          ].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
        );
      }
      saved
        .filter((part) => part.receiptsFailed)
        .forEach((part) =>
          enqueueSnackbar(
            `Foto bukti nota gagal diunggah. Tambahkan lagi dari riwayat belanja #${part.purchaseId}.`,
            { variant: "warning" }
          )
        );

      if (failure) {
        const reason =
          failure?.response?.data?.message ||
          "Belum mendapat konfirmasi penyimpanan. Coba simpan lagi dengan data yang sama.";
        if (!saved.length) {
          enqueueSnackbar(reason, { variant: "error" });
          return;
        }
        // The first nota is in: the form keeps only the lines and the share of
        // the footer that are not, so saving again cannot record them twice.
        const [rest] = notaParts.slice(saved.length);
        setRows(rest.rows);
        setExtraItems([]);
        setForm((current) => ({
          ...current,
          shippingCost: rest.footer.shippingCost ? String(rest.footer.shippingCost) : "",
          ...(rest.footer.discountType !== "percent" && {
            discountValue: rest.footer.discountValue ? String(rest.footer.discountValue) : "",
          }),
        }));
        enqueueSnackbar(
          `Barang ${saved[0].kind.label} sudah tersimpan (nota #${saved[0].purchaseId}), ${PURCHASE_KINDS[rest.kindKey].label} belum: ${reason}`,
          { variant: "error" }
        );
        return;
      }

      enqueueSnackbar(
        status === "draft"
          ? saved.length > 1
            ? "Tersimpan sebagai 2 draft nota: Bahan Baku dan Lainnya. Stok dan saldo berubah setelah diposting admin."
            : "Draft nota tersimpan. Stok dan saldo berubah setelah diposting admin."
          : saved.length > 1
            ? "Belanja tersimpan sebagai 2 nota: Bahan Baku dan Lainnya."
            : saved[0].kind.key === "supply"
              ? "Belanja lainnya tersimpan dan stoknya bertambah."
              : "Belanja tersimpan dan stok berhasil ditambahkan.",
        { variant: "success" }
      );
      // The history opens on the tab of the first line.
      const firstKind = kindKeyOfCategory(rows[0].category);
      onSaved(firstKind, status, firstKind === "supply" ? itemOf(rows[0])?.category || rows[0].category : "");
      reset();
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  // The form's submit button is "Simpan & Posting".
  const submit = async (event) => {
    event.preventDefault();
    await save("posted");
  };

  return {
    form,
    setForm,
    rows,
    updateRow,
    categoryOptions: CATEGORY_OPTIONS[editingDraft?.kind || "all"],
    changeCategory,
    selectItem,
    addRow,
    removeRow,
    saving,
    supplierOptions,
    itemOf,
    itemChoicesOf,
    merkOptions: merk.options,
    // Only bahan baku are asked their merk.
    merkOptionsFor: (itemId) => merk.optionsFor("raw", itemId),
    paymentSourceOptions,
    selectedSource,
    totals,
    notaParts,
    canPost,
    editingDraft,
    loadDraft,
    reset,
    receipts,
    savedReceipts,
    receiptLimit,
    preparingReceipts,
    addReceipts,
    removeReceipt,
    removeSavedReceipt,
    createSupplier,
    createItem,
    createMerk: merk.create,
    submit,
    saveDraft: () => save("draft"),
  };
};

export default usePurchaseForm;
