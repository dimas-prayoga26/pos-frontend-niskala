import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { rangeParams } from "../utils/periods";
import { PURCHASE_KINDS } from "../utils/purchaseKinds";
import { HISTORY_PAGE_SIZE, splitByKemasan } from "../utils/shopping";

const NO_ROWS = [];
const groupKey = (group) => `${group.stockItemId || group.itemName}|${group.kemasanKey ?? ""}`;

// Paged, searchable purchase history of one Jenis Belanja (PURCHASE_KINDS),
// optionally of one kategori (barang Lainnya) and of a period (range: from/to),
// in one of two views:
// - "nota" (Per Struk): posted nota with their barang, plus the count and
//   Grand Total of every matching nota (TOTAL PENGELUARAN, all pages);
// - "item" (Per Item): one group per item and kemasan (splitByKemasan), its purchases newest first, the
//   count of items and the cost of every matching line (TOTAL PENGELUARAN, all
//   pages), and the group whose detail dialog is open (kept in sync with
//   refetched data).
const usePurchaseHistory = (kind = PURCHASE_KINDS.raw, { category = "", view = "nota", range = {} } = {}) => {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedGroup, setSelectedGroup] = useState(null);
  const isNota = view === "nota";
  const period = rangeParams(range);

  const history = useQuery({
    queryKey: [kind.historyKey, view, category, period.from || "", period.to || "", search, page],
    queryFn: () => (isNota ? kind.listNotas : kind.list)({ search, page, ...(category && { category }), ...period }),
    // Keep showing the rows while another page, search or period loads, but
    // never those of another view, Jenis Belanja or kategori.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey.slice(0, 3).join("|") === [kind.historyKey, view, category].join("|")
        ? previous
        : undefined,
  });
  const historyData = history.data?.data?.data;
  // Semua (BELANJA_HISTORY) lists struks, each with the nota of its belanja.
  const notas = (isNota && (historyData?.notas || historyData?.struks)) || NO_ROWS;
  const groups = (!isNota && historyData?.itemGroups) || NO_ROWS;
  const itemGroups = useMemo(() => (groups === NO_ROWS ? NO_ROWS : splitByKemasan(groups)), [groups]);
  const notaCount = isNota ? Number(historyData?.total || 0) : 0;
  const itemCount = isNota ? 0 : Number(historyData?.groupTotal || 0);
  const totalSpending = historyData?.totalSpending ?? null;
  const rowCount = isNota ? historyData?.total : historyData?.groupTotal;
  const totalPages = Math.max(1, Math.ceil(Number(rowCount || 0) / HISTORY_PAGE_SIZE));

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  // Replace the open group with its refetched version; close it if it vanished.
  useEffect(() => {
    if (!selectedGroup) return;

    const freshGroup = itemGroups.find((group) => groupKey(group) === groupKey(selectedGroup));

    if (freshGroup) {
      setSelectedGroup(freshGroup);
    } else if (!history.isFetching) {
      setSelectedGroup(null);
    }
  }, [history.isFetching, itemGroups, selectedGroup]);

  return {
    history,
    notas,
    notaCount,
    totalSpending,
    itemGroups,
    itemCount,
    page,
    setPage,
    totalPages,
    search,
    changeSearch: (value) => {
      setSearch(value);
      setPage(1);
    },
    selectedGroup,
    setSelectedGroup,
  };
};

export default usePurchaseHistory;
