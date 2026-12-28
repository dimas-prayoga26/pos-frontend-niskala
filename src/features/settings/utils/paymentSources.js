export { formatSaldo } from "../../../shared/lib/format";

const REFERENCE_LABELS = {
  manual: "Catat manual",
  purchase: "Belanja",
  purchase_edit: "Ubah item belanja",
  purchase_delete: "Hapus item belanja",
  supply_purchase: "Belanja lainnya",
  supply_purchase_edit: "Ubah item belanja lainnya",
  supply_purchase_delete: "Hapus item belanja lainnya",
  order: "Penjualan",
};

export const getMutationLabel = (mutation) =>
  REFERENCE_LABELS[mutation.referenceType] || mutation.referenceType;
