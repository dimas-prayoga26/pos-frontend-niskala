import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { deletePostedNota, updatePostedNota } from "../api";

// A struk may hold a nota of both kinds, so both refresh.
const CHANGED_KEYS = [
  "purchases",
  "supply-purchases",
  "belanja-notas",
  "purchase-summary",
  "shopping-suppliers",
  "shopping-activity-logs",
  "stock-items",
  "supply-items",
  "payment-sources",
  "payment-source-mutations",
  "payment-source-spending",
  "payment-gap",
  "payment-gap-reasons",
  "payment-gap-spending",
];

// The Aksi of a posted nota (admins): Ubah (tanggal, toko, sumber pembayaran,
// catatan, kategori of barang Lainnya) and Hapus, which takes its stock and saldo back. editing / deleting
// hold the nota whose dialog is open.
const usePurchaseNotaActions = () => {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const refresh = () =>
    Promise.all(CHANGED_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
  const failed = (fallback) => (error) =>
    enqueueSnackbar(error?.response?.data?.message || fallback, { variant: "error" });

  const updateMutation = useMutation({
    mutationFn: updatePostedNota,
    onSuccess: async () => {
      enqueueSnackbar("Nota berhasil diubah.", { variant: "success" });
      setEditing(null);
      await refresh();
    },
    onError: failed("Gagal mengubah nota."),
  });
  const deleteMutation = useMutation({
    mutationFn: deletePostedNota,
    onSuccess: async () => {
      enqueueSnackbar("Nota berhasil dihapus.", { variant: "success" });
      setDeleting(null);
      await refresh();
    },
    onError: failed("Gagal menghapus nota."),
  });

  return {
    editing,
    startEdit: setEditing,
    cancelEdit: () => setEditing(null),
    // changes: only the fields that were changed.
    saveEdit: (changes) => updateMutation.mutate({ kind: editing.kind, id: editing.id, ...changes }),
    isSaving: updateMutation.isPending,
    deleting,
    startDelete: setDeleting,
    cancelDelete: () => setDeleting(null),
    // On Semua the whole struk goes (numbers: its nota), in a tab of one kind that nota.
    confirmDelete: () =>
      deleteMutation.mutate({ kind: deleting.kind, id: deleting.id, wholeStruk: Boolean(deleting.numbers) }),
    isDeleting: deleteMutation.isPending,
  };
};

export default usePurchaseNotaActions;
