import { useMutation, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { deleteStockOpname, recordStockOpname } from "../api";

const showError = (fallback) => (error) => {
  enqueueSnackbar(error?.response?.data?.message || fallback, { variant: "error" });
};

// Stock Opname (Penyesuaian Stok): save the physical count of a bahan, or
// undo the latest count of an item. onRecorded closes the dialog.
const useOpnameActions = ({ onRecorded }) => {
  const queryClient = useQueryClient();
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["stock-items"] });
    queryClient.invalidateQueries({ queryKey: ["semi-items"] });
    queryClient.invalidateQueries({ queryKey: ["stock-opnames"] });
  };

  const recordMutation = useMutation({
    mutationFn: recordStockOpname,
    onSuccess: (response) => {
      refresh();
      enqueueSnackbar(response?.data?.message || "Stock opname disimpan.", { variant: "success" });
      onRecorded();
    },
    onError: showError("Gagal menyimpan stock opname."),
  });
  const undoMutation = useMutation({
    mutationFn: deleteStockOpname,
    onSuccess: () => {
      refresh();
      enqueueSnackbar("Stock opname dibatalkan, stok kembali seperti sebelumnya.", { variant: "success" });
    },
    onError: showError("Gagal membatalkan stock opname."),
  });

  return {
    // kind: "raw" | "semi"; one bahan's count from the Penyesuaian Stok dialog.
    record: (kind, item, { actualStock, note }) =>
      recordMutation.mutate({ kind, counts: [{ itemId: Number(item.id || item._id), actualStock }], note }),
    isRecording: recordMutation.isPending,
    undo: (opname) => undoMutation.mutate({ kind: opname.kind, id: opname.id }),
    isUndoing: undoMutation.isPending,
  };
};

export default useOpnameActions;
