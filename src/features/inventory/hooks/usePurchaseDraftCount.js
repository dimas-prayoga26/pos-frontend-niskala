import { useQuery } from "@tanstack/react-query";
import { PURCHASE_KINDS } from "../utils/purchaseKinds";

// Draft nota waiting to be posted, for the badge of the "Pengeluaran" menu.
// Shares its queries (and their realtime refresh) with the drafts panel.
// enabled: only admins open Pengeluaran, so kasir ask nothing.
const usePurchaseDraftCount = ({ enabled = true } = {}) => {
  const raw = useQuery({ queryKey: ["purchase-drafts", "raw"], queryFn: PURCHASE_KINDS.raw.listDrafts, enabled });
  const supply = useQuery({ queryKey: ["purchase-drafts", "supply"], queryFn: PURCHASE_KINDS.supply.listDrafts, enabled });

  return (raw.data?.data?.data?.length || 0) + (supply.data?.data?.data?.length || 0);
};

export default usePurchaseDraftCount;
