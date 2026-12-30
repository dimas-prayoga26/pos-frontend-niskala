import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { PURCHASE_KINDS, historyKeysOf } from "../utils/purchaseKinds";
import { lineTotal, parseShoppingQuantity, unitPriceFromTotal } from "../utils/shopping";
import { needsIsi } from "../utils/units";

const EMPTY_EDIT_FORM = { quantity: "", unit: "", packSize: "", unitPrice: "", merkId: "", note: "" };

// Edit and delete of a single purchase line (admin only). Both change stock on
// the server, so stock items and purchases are refetched afterwards.
// merkPayloadOf (useMerkOptions) sends the merk of the line.
const usePurchaseItemActions = (kind = PURCHASE_KINDS.raw, { merkPayloadOf } = {}) => {
  const queryClient = useQueryClient();
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_EDIT_FORM);

  const refreshAfterItemChange = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [kind.stockKey] }),
      ...historyKeysOf(kind).map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
      queryClient.invalidateQueries({ queryKey: ["purchase-summary"] }),
      queryClient.invalidateQueries({ queryKey: ["shopping-merks"] }),
      queryClient.invalidateQueries({ queryKey: ["payment-sources"] }),
      queryClient.invalidateQueries({ queryKey: ["payment-source-mutations"] }),
      ...["payment-gap", "payment-gap-reasons", "payment-gap-spending"].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] })
      ),
    ]);
  };

  const updateItemMutation = useMutation({
    mutationFn: (data) => kind.updateItem(data),
    onSuccess: async () => {
      enqueueSnackbar("Item belanja berhasil diubah.", { variant: "success" });
      setEditingItem(null);
      await refreshAfterItemChange();
    },
    onError: (error) => {
      enqueueSnackbar(error?.response?.data?.message || "Gagal mengubah item belanja.", {
        variant: "error",
      });
    },
  });
  const deleteItemMutation = useMutation({
    mutationFn: (id) => kind.deleteItem(id),
    onSuccess: async () => {
      enqueueSnackbar("Item belanja berhasil dihapus.", { variant: "success" });
      await refreshAfterItemChange();
    },
    onError: (error) => {
      enqueueSnackbar(error?.response?.data?.message || "Gagal menghapus item belanja.", {
        variant: "error",
      });
    },
  });

  // The edit form, like the purchase form, takes the gramasi and the line
  // total; a unit the stock unit cannot come from (10 pcs of minyak in ml, 1
  // dus of Aqua) also takes its isi. A line with an isi on a unit that needs
  // none (10 ml isi 1.000 ml) opens as what it put into stock (10.000 ml).
  // A spending-only line (rekap belanja, no stock quantity) opens as written.
  const startEdit = (item) => {
    const keepsIsi =
      kind.showUnits && item.stockQuantity !== null && item.packSize != null && needsIsi(item.unit, item.stockUnit);
    const opensAsStock = kind.showUnits && item.packSize != null && !keepsIsi && Number(item.stockQuantity) > 0;
    setEditingItem(item);
    setEditForm({
      quantity: String((opensAsStock ? item.stockQuantity : item.quantity) ?? ""),
      unit: (opensAsStock && item.stockUnit) || item.unit || "",
      packSize: keepsIsi ? String(item.packSize) : "",
      unitPrice: String(item.total ?? ""),
      merkId: item.merkId || "",
      note: item.note || "",
    });
  };

  const submitEdit = (event) => {
    event.preventDefault();
    const quantity = parseShoppingQuantity(editForm.quantity);

    // A spending-only line may keep no satuan and a gramasi of 0 (a sayur of
    // unknown gramasi).
    const spendingOnly = editingItem?.stockQuantity === null;
    if (
      !editingItem ||
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      (quantity === 0 && !spendingOnly) ||
      (!editForm.unit && !spendingOnly) ||
      editForm.unitPrice === ""
    ) {
      enqueueSnackbar("Lengkapi gramasi, satuan, dan harga total.", {
        variant: "error",
      });
      return;
    }

    const withIsi = kind.showUnits && !spendingOnly && needsIsi(editForm.unit, editingItem.stockUnit);
    const packSize = withIsi ? parseShoppingQuantity(editForm.packSize) : null;
    if (withIsi && !(packSize > 0)) {
      enqueueSnackbar(`Isi 1 ${editForm.unit} wajib diisi, mis. 1000.`, { variant: "error" });
      return;
    }

    const merkChanged = String(editForm.merkId || "") !== String(editingItem.merkId || "");
    const note = String(editForm.note || "").trim();
    const noteChanged = note !== (editingItem.note || "");
    updateItemMutation.mutate({
      id: editingItem.id,
      quantity,
      unit: editForm.unit,
      // The isi a unit needs, or null to drop one a line had.
      ...((withIsi || editingItem.packSize != null) && { packSize }),
      unitPrice: unitPriceFromTotal(quantity, editForm.unitPrice),
      // Kept as typed (see buildPurchasePayload).
      total: lineTotal({ unitPrice: editForm.unitPrice }),
      // A changed merk: the chosen one, or an empty one to drop it. The
      // server keeps the merk when none is sent.
      ...(merkPayloadOf && merkChanged && { merkId: "", ...merkPayloadOf(editForm.merkId) }),
      // The catatan only when changed ("" clears it); kept otherwise.
      ...(noteChanged && { note }),
    });
  };

  const removeItem = (item) => {
    if (!window.confirm(`Hapus belanja ${item.itemName || "barang"} ini?`)) return;

    deleteItemMutation.mutate(item.id);
  };

  return {
    editingItem,
    setEditingItem,
    editForm,
    setEditForm,
    startEdit,
    submitEdit,
    isSaving: updateItemMutation.isPending,
    removeItem,
    isDeleting: deleteItemMutation.isPending,
  };
};

export default usePurchaseItemActions;
