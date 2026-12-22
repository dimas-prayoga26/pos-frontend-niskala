import {
  deletePurchaseAttachment,
  deletePurchaseDraft,
  deletePurchaseItem,
  deleteSupplyPurchaseAttachment,
  deleteSupplyPurchaseDraft,
  deleteSupplyPurchaseItem,
  getBelanjaNotas,
  getPurchaseDrafts,
  getPurchaseNotas,
  getPurchases,
  getSupplyPurchaseDrafts,
  getSupplyPurchaseNotas,
  getSupplyPurchases,
  savePurchase,
  saveSupplyPurchase,
  updatePurchaseDraft,
  updatePurchaseItem,
  updateSupplyPurchaseDraft,
  updateSupplyPurchaseItem,
  uploadPurchaseAttachments,
  uploadSupplyPurchaseAttachments,
} from "../api";

// Kategori of barang "Lainnya" (pos-backend supply.repository SUPPLY_CATEGORIES).
export const SUPPLY_CATEGORIES = ["Peralatan", "Perlengkapan", "Promosi", "Operasional"];
// The only barang Lainnya kept as an asset (Pengeluaran Peralatan (Asset)); the others (wifi,
// promosi, ...) are spent, so they show no stok or nilai asset.
export const ASSET_CATEGORY = "Peralatan";
// Kategori of a line in Tambah Belanja: bahan baku, or one of the kategori
// Lainnya. It decides where the line is recorded (PURCHASE_KINDS).
export const RAW_CATEGORY = "Bahan Baku";
export const PURCHASE_CATEGORIES = [RAW_CATEGORY, ...SUPPLY_CATEGORIES];
export const kindKeyOfCategory = (category) => (category === RAW_CATEGORY ? "raw" : "supply");
const toOption = (name) => ({ id: name, text: name });
export const CATEGORY_OPTIONS = {
  all: PURCHASE_CATEGORIES.map(toOption),
  raw: [toOption(RAW_CATEGORY)],
  supply: SUPPLY_CATEGORIES.map(toOption),
};

// The two kinds of nota. Both are made from the same "Tambah Belanja" form,
// where the Kategori of each line picks one, and share the nota (tanggal, toko,
// sumber pembayaran, bukti nota); they differ in where the items are stocked
// and which endpoints record them.
export const PURCHASE_KINDS = {
  raw: {
    key: "raw",
    label: RAW_CATEGORY,
    // Bahan baku are bought in gr, ml, pcs, ... and converted to their stock unit.
    showUnits: true,
    // The moving average cost per stock unit: it is the COGS (HPP) of menus.
    costLabel: "COGS",
    itemIdKey: "stockItemId",
    historyKey: "purchases",
    stockKey: "stock-items",
    list: getPurchases,
    listNotas: getPurchaseNotas,
    save: savePurchase,
    listDrafts: getPurchaseDrafts,
    updateDraft: updatePurchaseDraft,
    deleteDraft: deletePurchaseDraft,
    updateItem: updatePurchaseItem,
    deleteItem: deletePurchaseItem,
    uploadAttachments: uploadPurchaseAttachments,
    deleteAttachment: deletePurchaseAttachment,
  },
  supply: {
    key: "supply",
    label: "Lainnya",
    // Counted per piece: no unit is asked or shown.
    showUnits: false,
    // Never in HPP: the moving average is only the average purchase price
    // (it values the stock), not a COGS.
    costLabel: "Harga Rata-rata",
    itemIdKey: "supplyItemId",
    historyKey: "supply-purchases",
    stockKey: "supply-items",
    list: getSupplyPurchases,
    listNotas: getSupplyPurchaseNotas,
    save: saveSupplyPurchase,
    listDrafts: getSupplyPurchaseDrafts,
    updateDraft: updateSupplyPurchaseDraft,
    deleteDraft: deleteSupplyPurchaseDraft,
    updateItem: updateSupplyPurchaseItem,
    deleteItem: deleteSupplyPurchaseItem,
    uploadAttachments: uploadSupplyPurchaseAttachments,
    deleteAttachment: deleteSupplyPurchaseAttachment,
  },
};

// The Semua history: posted nota of both kinds, one struk per belanja (a
// belanja of bahan baku and barang Lainnya is saved as two nota that share a
// belanjaKey). Per Struk only; each kind keeps its own tabs.
export const BELANJA_HISTORY = {
  key: "all",
  label: "Semua",
  showUnits: true,
  historyKey: "belanja-notas",
  listNotas: getBelanjaNotas,
};
// The history queries to refetch after a nota of this kind changed.
export const historyKeysOf = (kind) => [kind.historyKey, BELANJA_HISTORY.historyKey];

// Tabs of the Belanja history: Semua (the default), bahan baku, then barang
// Lainnya per kategori.
export const HISTORY_TABS = [
  { key: "all", kindKey: "all", label: BELANJA_HISTORY.label, category: "" },
  { key: "raw", kindKey: "raw", label: PURCHASE_KINDS.raw.label, category: "" },
  ...SUPPLY_CATEGORIES.map((category) => ({ key: `supply:${category}`, kindKey: "supply", label: category, category })),
];
// Views of the Belanja history: Per Struk (each nota with its barang, the
// default) or Per Item (one row per bahan or barang); Semua has Per Struk only.
export const HISTORY_VIEWS = [
  { key: "nota", label: "Per Struk" },
  { key: "item", label: "Per Item" },
];
export const historyTabOf = (kindKey, category = "") =>
  HISTORY_TABS.find((tab) => tab.kindKey === kindKey && (kindKey !== "supply" || tab.category === category)) ||
  HISTORY_TABS.find((tab) => tab.kindKey === kindKey);
