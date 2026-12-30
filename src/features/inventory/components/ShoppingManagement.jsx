import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { getMerks, getPaymentSources, getShoppingSummary, getShoppingSuppliers } from "../api";
import useMerkOptions from "../hooks/useMerkOptions";
import usePurchaseForm from "../hooks/usePurchaseForm";
import usePurchaseHistory from "../hooks/usePurchaseHistory";
import usePurchaseItemActions from "../hooks/usePurchaseItemActions";
import usePurchaseItemDetail from "../hooks/usePurchaseItemDetail";
import usePurchaseNotaActions from "../hooks/usePurchaseNotaActions";
import { DEFAULT_PERIOD, PERIOD_OPTIONS, periodRange, rangeLabel, rangeParams } from "../utils/periods";
import { exportRekapToExcel, fetchAllNotas, openPrintWindow, printRekap } from "../utils/purchaseExport";
import { strukAsNota } from "../utils/belanjaStruk";
import { ASSET_CATEGORY, BELANJA_HISTORY, HISTORY_TABS, HISTORY_VIEWS, PURCHASE_KINDS, historyTabOf, kindKeyOfCategory } from "../utils/purchaseKinds";
import PurchaseDraftsPanel from "./shopping/PurchaseDraftsPanel";
import PurchaseFormDialog from "./shopping/PurchaseFormDialog";
import PurchaseHistoryDialog from "./shopping/PurchaseHistoryDialog";
import PurchaseHistoryTable from "./shopping/PurchaseHistoryTable";
import PurchaseItemEditDialog from "./shopping/PurchaseItemEditDialog";
import PurchaseNotaDeleteDialog from "./shopping/PurchaseNotaDeleteDialog";
import PurchaseNotaDialog from "./shopping/PurchaseNotaDialog";
import PurchaseNotaEditDialog from "./shopping/PurchaseNotaEditDialog";
import PurchaseNotaTable from "./shopping/PurchaseNotaTable";
import PurchasePeriodBar from "./shopping/PurchasePeriodBar";
import PurchaseSummaryCards from "./shopping/PurchaseSummaryCards";
import PurchaseReceiptsDialog from "./shopping/PurchaseReceiptsDialog";
import ShoppingActivityLogDialog from "./shopping/ShoppingActivityLogDialog";
import { buttonClass, inputClass } from "./shopping/styles";

const NO_SOURCES = [];
const NO_ITEMS = [];
const toggleClass = (active) =>
  `rounded-md px-4 py-2 transition-colors ${
    active ? "bg-[#a79981] text-[#101010]" : "text-[#ababab] hover:bg-[#333] hover:text-white"
  }`;

// The one place for belanja (the "Belanja" menu): the "Tambah Belanja" form for both Jenis
// Belanja (bahan baku, lainnya), the draft nota waiting to be posted, and
// the searchable history, in tabs Semua (every belanja as one struk, a
// belanja of bahan baku and barang Lainnya included), Bahan Baku and the
// kategori of barang Lainnya (Peralatan, Perlengkapan, Promosi, Operasional),
// each kind by itself, shown Per Struk (each
// nota with its barang) or Per Item (one row per item with its latest purchase
// and COGS, or Harga Rata-rata for Lainnya), both closed by TOTAL PENGELUARAN.
// Clicking a nota opens its Detail Struk (its lines, where admins change or
// delete one); a Per Item row, or the Riwayat of a line, opens the barang
// detail: stok, COGS, riwayat and log, with the same actions. The Aksi column
// changes (tanggal, toko, sumber, catatan) or deletes a whole nota. A period filter (default
// Bulan Ini) narrows the history of every tab and its TOTAL PENGELUARAN, and
// exports it to Excel or PDF. Summary cards show the
// spending of the period per kind. Admins
// only (the menu is hidden from kasir). See SHOPPING.md in pos-backend.
// restockItems ({ stockItemId, unit }) open Tambah Belanja at once with
// a line for each. nota ({ id, category, date }, category as in Tambah Belanja)
// opens its Detail Struk at once, over the belanja of its day.
export default function ShoppingManagement({ stockItems, supplyItems = NO_ITEMS, isAdmin, restockItems, nota }) {
  const [showForm, setShowForm] = useState(() => Boolean(restockItems?.length));
  // History (admins): the activity log of every purchase line.
  const [showActivityLog, setShowActivityLog] = useState(false);
  const closeActivityLog = useCallback(() => setShowActivityLog(false), []);
  const [historyTab, setHistoryTab] = useState(HISTORY_TABS[0]);
  const [historyView, setHistoryView] = useState("nota");
  // Semua lists struk of both kinds, Per Struk only.
  const isAllTab = historyTab.kindKey === BELANJA_HISTORY.key;
  const listKind = isAllTab ? BELANJA_HISTORY : PURCHASE_KINDS[historyTab.kindKey];
  // The nota whose Detail Struk is open (Per Struk): { kindKey, id }; isSought:
  // its page is still to be found.
  const [openNotaRef, setOpenNotaRef] = useState(() =>
    nota ? { kindKey: kindKeyOfCategory(nota.category), id: nota.id, isSought: true } : null
  );
  // The nota whose bukti are open: { kindKey, id }.
  const [receiptRef, setReceiptRef] = useState(null);
  // The kind of nota the dialogs work on: the tab's, or on Semua the kind of
  // the nota (or bukti) opened from a struk.
  const historyKind = isAllTab
    ? PURCHASE_KINDS[openNotaRef?.kindKey || receiptRef?.kindKey || "raw"]
    : PURCHASE_KINDS[historyTab.kindKey];
  const [period, setPeriod] = useState(nota ? "custom" : DEFAULT_PERIOD);
  const [customRange, setCustomRange] = useState({ from: nota?.date || "", to: nota?.date || "" });
  const [isExporting, setIsExporting] = useState(false);
  // Every tab, Peralatan included, lists the nota of the selected period.
  const range = periodRange(period, customRange);
  const periodText = `${PERIOD_OPTIONS.find((option) => option.key === period)?.label}${
    period === "all" ? "" : ` (${rangeLabel(range)})`
  }`;
  // The summary cards follow the same period.
  const summaryParams = rangeParams(range);
  const summary = useQuery({
    queryKey: ["purchase-summary", summaryParams.from || "", summaryParams.to || ""],
    queryFn: () => getShoppingSummary(summaryParams),
  });
  // The barang whose Riwayat was opened from a line of it: { itemId, itemName }.
  const [notaLine, setNotaLine] = useState(null);
  // Bukti of a draft nota: { kind, id }.
  const [draftReceipts, setDraftReceipts] = useState(null);
  const suppliers = useQuery({
    queryKey: ["shopping-suppliers"],
    queryFn: getShoppingSuppliers,
  });
  const merks = useQuery({ queryKey: ["shopping-merks"], queryFn: getMerks });
  const merkList = merks.data?.data?.data || NO_ITEMS;
  // The merk picked or created while editing a posted line.
  const editMerk = useMerkOptions(merkList);
  // Active sources, with their saldo.
  const paymentSources = useQuery({
    queryKey: ["payment-sources", "active"],
    queryFn: () => getPaymentSources(),
  });
  const rawDrafts = useQuery({ queryKey: ["purchase-drafts", "raw"], queryFn: PURCHASE_KINDS.raw.listDrafts });
  const supplyDrafts = useQuery({ queryKey: ["purchase-drafts", "supply"], queryFn: PURCHASE_KINDS.supply.listDrafts });
  const drafts = useMemo(
    () =>
      [...(rawDrafts.data?.data?.data || []), ...(supplyDrafts.data?.data?.data || [])].sort((a, b) =>
        String(b.createdAt).localeCompare(String(a.createdAt))
      ),
    [rawDrafts.data, supplyDrafts.data]
  );
  const historyState = usePurchaseHistory(listKind, {
    category: historyTab.category,
    view: isAllTab ? "nota" : historyView,
    range,
  });
  const {
    history,
    notas,
    notaCount,
    totalSpending,
    itemGroups,
    itemCount,
    page,
    setPage,
    totalPages,
    selectedGroup,
    setSelectedGroup,
  } = historyState;
  const isNotaView = isAllTab || historyView === "nota";
  // The nota of the page: on Semua those of every struk.
  const listedNotas = useMemo(() => (isAllTab ? notas.flatMap((struk) => struk.parts) : notas), [isAllTab, notas]);
  const strukRows = useMemo(() => (isAllTab ? notas.map(strukAsNota) : notas), [isAllTab, notas]);
  // Read from the refetched page, so a changed or deleted line shows at once.
  const findListed = (ref) =>
    (ref && listedNotas.find((nota) => nota.kind === ref.kindKey && nota.id === ref.id)) || null;
  const openNota = findListed(openNotaRef);
  const itemDetail = usePurchaseItemDetail(historyKind, notaLine);
  // The barang whose detail is open: a line of a struk, or a Per Item row.
  const openGroup = notaLine ? itemDetail.group : selectedGroup;
  const itemActions = usePurchaseItemActions(historyKind, { merkPayloadOf: editMerk.payloadOf });
  const notaActions = usePurchaseNotaActions();
  // Barang Lainnya other than Peralatan are spent, not kept: no stok, nilai
  // asset or harga rata-rata.
  const hasStock = useCallback(
    (group) => historyKind.showUnits || group?.category === ASSET_CATEGORY,
    [historyKind.showUnits]
  );
  const showHistoryOf = (tab, view = historyView) => {
    setHistoryTab(tab);
    setHistoryView(tab.kindKey === BELANJA_HISTORY.key ? "nota" : view);
    setOpenNotaRef(null);
    setNotaLine(null);
    setSelectedGroup(null);
    setPage(1);
  };
  const changePeriod = (next) => {
    setPeriod(next);
    setPage(1);
  };
  const changeCustomRange = (next) => {
    setCustomRange(next);
    setPage(1);
  };
  // The nota of the tab, period and search (all pages) to Excel or PDF.
  const exportRekap = async (format) => {
    if (isExporting) return;
    const printWindow = format === "pdf" ? openPrintWindow() : null;
    if (format === "pdf" && !printWindow) {
      enqueueSnackbar("Browser memblokir jendela cetak. Izinkan pop-up untuk Export PDF.", { variant: "warning" });
      return;
    }
    setIsExporting(true);
    try {
      const { notas: allNotas, totalSpending: spent } = await fetchAllNotas(listKind, {
        search: historyState.search,
        ...(historyTab.category && { category: historyTab.category }),
        ...rangeParams(range),
      });
      if (!allNotas.length) {
        printWindow?.close();
        enqueueSnackbar("Tidak ada nota untuk diexport pada periode ini.", { variant: "info" });
        return;
      }
      const rekap = { notas: allNotas, totalSpending: spent, tabLabel: historyTab.label, range, periodText, showUnits: listKind.showUnits };
      if (printWindow) printRekap(printWindow, rekap);
      else exportRekapToExcel(rekap);
    } catch (error) {
      printWindow?.close();
      enqueueSnackbar(error?.response?.data?.message || "Export gagal. Coba lagi.", { variant: "error" });
    } finally {
      setIsExporting(false);
    }
  };
  const purchaseForm = usePurchaseForm({
    suppliers: suppliers.data?.data?.data || [],
    merks: merkList,
    stockItems,
    supplyItems,
    paymentSources: paymentSources.data?.data?.data || NO_SOURCES,
    canPost: Boolean(isAdmin),
    initialItems: restockItems || NO_ITEMS,
    // Show the history of what was just posted: on Semua it is there too.
    onSaved: (savedKindKey, status, category) => {
      setShowForm(false);
      if (status === "posted" && !isAllTab) showHistoryOf(historyTabOf(savedKindKey, category));
    },
  });
  const openDraft = (draft) => {
    purchaseForm.loadDraft(draft);
    setShowForm(true);
  };
  const closeDraftReceipts = useCallback(() => setDraftReceipts(null), []);
  const draftForReceipts =
    draftReceipts && drafts.find((draft) => draft.kind === draftReceipts.kind && draft.id === draftReceipts.id);
  const { editingItem, setEditingItem } = itemActions;

  const isDialogOpen = Boolean(
    showForm || openGroup || openNota || editingItem || notaActions.editing || notaActions.deleting
  );

  // Lock page scrolling while any dialog is open.
  useEffect(() => {
    if (!isDialogOpen) return undefined;

    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previous;
    };
  }, [isDialogOpen]);

  // The open nota left the page (another period, search or page): close it. One
  // opened from elsewhere is looked for on the next pages of its day first.
  useEffect(() => {
    if (!openNotaRef || history.isFetching) return;
    const { isSought, ...ref } = openNotaRef;
    if (openNota) {
      if (isSought) setOpenNotaRef(ref);
    } else if (isSought && page < totalPages) {
      setPage(page + 1);
    } else {
      if (isSought && !history.isError) enqueueSnackbar(`Nota #${ref.id} tidak ditemukan.`, { variant: "info" });
      setOpenNotaRef(null);
    }
  }, [history.isError, history.isFetching, openNota, openNotaRef, page, setPage, totalPages]);

  // The barang opened from a nota lost its last line, or could not be loaded.
  useEffect(() => {
    if (itemDetail.isError) enqueueSnackbar("Detail barang gagal dimuat.", { variant: "error" });
    if (itemDetail.isGone || itemDetail.isError) setNotaLine(null);
  }, [itemDetail.isError, itemDetail.isGone]);

  const closeHistoryDetail = useCallback(() => {
    setNotaLine(null);
    setSelectedGroup(null);
    setEditingItem(null);
    setReceiptRef(null);
  }, [setEditingItem, setSelectedGroup]);
  const closeNotaDetail = useCallback(() => {
    setOpenNotaRef(null);
    setEditingItem(null);
    setReceiptRef(null);
  }, [setEditingItem]);
  const closeReceipts = useCallback(() => setReceiptRef(null), []);
  // Bukti opened from a dialog belong to its kind of nota.
  const openReceiptsOf = (purchaseId) => setReceiptRef({ kindKey: historyKind.key, id: purchaseId });
  // Read from the refetched group or nota so added or deleted photos show at once.
  const receiptAttachments = openGroup
    ? openGroup.histories.find((item) => item.purchaseId === receiptRef?.id)?.attachments || []
    : findListed(receiptRef)?.attachments || [];

  return (
    <section className="mb-5 rounded-lg bg-[#1f1f1f] p-4 text-[#f5f5f5]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Nota Belanja</h3>
          <p className="mt-1 text-sm text-[#ababab]">
            Belanja bahan baku dan lainnya, riwayatnya per struk atau per item. Klik struk atau item untuk melihat detailnya.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
          {isAdmin && (
            <button
              className="whitespace-nowrap rounded-lg border border-[#a79981]/60 px-4 py-2 font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10"
              onClick={() => setShowActivityLog(true)}
              type="button"
            >
              History
            </button>
          )}
          <button
            className={`${buttonClass} whitespace-nowrap`}
            onClick={() => setShowForm(true)}
            type="button"
          >
            Tambah Belanja
          </button>
          <input
            className={`${inputClass} sm:w-64`}
            type="search"
            aria-label="Cari riwayat belanja"
            placeholder="Nama toko, barang, atau merk"
            value={historyState.search}
            onChange={(event) => historyState.changeSearch(event.target.value)}
          />
        </div>
      </div>

      <PurchasePeriodBar
        period={period}
        onPeriodChange={changePeriod}
        customRange={customRange}
        onCustomRangeChange={changeCustomRange}
        rangeText={period === "all" || period === "custom" ? "" : rangeLabel(range)}
        onExport={exportRekap}
        isExporting={isExporting}
      />

      <PurchaseSummaryCards
        summary={summary.data?.data?.data}
        range={range}
        isLoading={summary.isPending}
        isError={summary.isError}
      />

      <PurchaseDraftsPanel
        drafts={drafts}
        canPost={Boolean(isAdmin)}
        onOpen={openDraft}
        onOpenReceipts={(draft) => setDraftReceipts({ kind: draft.kind, id: draft.id })}
        onDeleted={(draft) => {
          const editing = purchaseForm.editingDraft;
          if (editing && editing.kind === draft.kind && editing.id === draft.id) purchaseForm.reset();
        }}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Riwayat jenis belanja"
          className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-[#181818] p-1 text-sm font-semibold"
        >
          {HISTORY_TABS.map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={historyTab.key === option.key}
              onClick={() => showHistoryOf(option)}
              className={toggleClass(historyTab.key === option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div
          role="group"
          aria-label="Tampilan riwayat"
          className="flex w-fit gap-1 rounded-lg bg-[#181818] p-1 text-sm font-semibold"
        >
          {HISTORY_VIEWS.filter((option) => !isAllTab || option.key === "nota").map((option) => (
            <button
              key={option.key}
              type="button"
              aria-pressed={historyView === option.key}
              onClick={() => showHistoryOf(historyTab, option.key)}
              className={toggleClass(historyView === option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {history.isError && (
        <p role="alert" className="text-red-400">
          Riwayat belanja gagal dimuat.{" "}
          <button onClick={() => history.refetch()} className="underline" type="button">
            Coba lagi
          </button>
        </p>
      )}
      {history.isPending && <p>Memuat riwayat belanja...</p>}
      {!history.isPending && !history.isError && !(isNotaView ? notas.length : itemGroups.length) && (
        <p className="py-5 text-center text-[#ababab]">
          {isAllTab ? "Belum ada belanja tersimpan." : `Belum ada belanja ${historyTab.label.toLowerCase()} tersimpan.`}
        </p>
      )}

      {!history.isPending && !history.isError && isNotaView && notas.length > 0 && (
        <PurchaseNotaTable
          notas={strukRows}
          notaCount={notaCount}
          countLabel={isAllTab ? "struk" : "nota"}
          totalSpending={totalSpending}
          periodText={periodText}
          isAdmin={isAdmin}
          onOpenNota={(nota) => setOpenNotaRef({ kindKey: nota.kind || historyKind.key, id: nota.id })}
          onOpenReceipts={(purchaseId, kindKey) => setReceiptRef({ kindKey: kindKey || historyKind.key, id: purchaseId })}
          onEditNota={notaActions.startEdit}
          onDeleteNota={notaActions.startDelete}
          showUnits={listKind.showUnits}
          showCategory={isAllTab}
        />
      )}
      {!history.isPending && !history.isError && !isNotaView && itemGroups.length > 0 && (
        <PurchaseHistoryTable
          itemGroups={itemGroups}
          itemCount={itemCount}
          totalSpending={totalSpending}
          periodText={periodText}
          onOpen={setSelectedGroup}
          showUnits={historyKind.showUnits}
          costLabel={historyKind.costLabel}
          hasStock={hasStock}
        />
      )}

      <div className="mt-4 flex items-center justify-end gap-3 text-sm">
        <button
          disabled={page <= 1 || history.isFetching}
          onClick={() => setPage((current) => current - 1)}
          className="disabled:opacity-40"
          type="button"
        >
          Sebelumnya
        </button>
        <span>
          {page} / {totalPages}
        </span>
        <button
          disabled={page >= totalPages || history.isFetching}
          onClick={() => setPage((current) => current + 1)}
          className="disabled:opacity-40"
          type="button"
        >
          Berikutnya
        </button>
      </div>

      {/* Hidden while the Riwayat of one of its barang is open, back after. */}
      {openNota && !openGroup && (
        <PurchaseNotaDialog
          nota={openNota}
          isAdmin={isAdmin}
          onClose={closeNotaDetail}
          onOpenItem={(item) => setNotaLine({ itemId: item[historyKind.itemIdKey] || null, itemName: item.itemName })}
          onEditItem={itemActions.startEdit}
          onDeleteItem={itemActions.removeItem}
          isDeleting={itemActions.isDeleting}
          onOpenReceipts={openReceiptsOf}
          showUnits={historyKind.showUnits}
        />
      )}

      {openGroup && (
        <PurchaseHistoryDialog
          group={openGroup}
          isAdmin={isAdmin}
          onClose={closeHistoryDetail}
          onEditItem={itemActions.startEdit}
          onDeleteItem={itemActions.removeItem}
          isDeleting={itemActions.isDeleting}
          onOpenReceipts={openReceiptsOf}
          showUnits={historyKind.showUnits}
          costLabel={historyKind.costLabel}
          showStock={hasStock(openGroup)}
        />
      )}

      {receiptRef && (
        <PurchaseReceiptsDialog
          purchaseId={receiptRef.id}
          attachments={receiptAttachments}
          isAdmin={isAdmin}
          onClose={closeReceipts}
          kind={PURCHASE_KINDS[receiptRef.kindKey]}
        />
      )}

      {draftForReceipts && (
        <PurchaseReceiptsDialog
          purchaseId={draftForReceipts.id}
          attachments={draftForReceipts.attachments}
          isAdmin
          onClose={closeDraftReceipts}
          kind={PURCHASE_KINDS[draftForReceipts.kind]}
        />
      )}

      {editingItem && (
        <PurchaseItemEditDialog
          itemName={editingItem.itemName || openGroup?.itemName}
          form={itemActions.editForm}
          onChange={(patch) => itemActions.setEditForm((current) => ({ ...current, ...patch }))}
          onSubmit={itemActions.submitEdit}
          onClose={() => setEditingItem(null)}
          isSaving={itemActions.isSaving}
          showUnits={historyKind.showUnits}
          stockUnit={editingItem.stockUnit || ""}
          previousStockQuantity={editingItem.stockQuantity}
          spendingOnly={editingItem.stockQuantity === null}
          // Barang Lainnya carry no merk.
          merkOptions={
            historyKind.key === "supply"
              ? undefined
              : editMerk.optionsFor(historyKind.key, editingItem[historyKind.itemIdKey] ?? openGroup?.stockItemId)
          }
          onCreateMerk={editMerk.create}
        />
      )}

      {notaActions.editing && (
        <PurchaseNotaEditDialog
          nota={notaActions.editing}
          suppliers={suppliers.data?.data?.data || NO_ITEMS}
          paymentSources={paymentSources.data?.data?.data || NO_SOURCES}
          onSave={notaActions.saveEdit}
          onClose={notaActions.cancelEdit}
          isSaving={notaActions.isSaving}
        />
      )}
      {notaActions.deleting && (
        <PurchaseNotaDeleteDialog
          nota={notaActions.deleting}
          onConfirm={notaActions.confirmDelete}
          onCancel={notaActions.cancelDelete}
          isDeleting={notaActions.isDeleting}
        />
      )}

      {showActivityLog && isAdmin && <ShoppingActivityLogDialog onClose={closeActivityLog} />}
      {showForm && (
        <PurchaseFormDialog purchaseForm={purchaseForm} onClose={() => setShowForm(false)} />
      )}
    </section>
  );
}
