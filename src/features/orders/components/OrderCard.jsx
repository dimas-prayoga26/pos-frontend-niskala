import { useState } from "react";
import {
  MdDeleteOutline,
  MdInfoOutline,
  MdMoreVert,
  MdPrint,
} from "react-icons/md";
import { enqueueSnackbar } from "notistack";
import { printOrderReceipt } from "../../../components/invoice/printOrderReceipt";
import { useReceiptPaperDialog } from "../../../components/invoice/useReceiptPaperDialog";
import { formatCurrency } from "../../../shared/lib/format";
import { formatDateAndTime } from "../../../shared/lib/dates";
import { getDisplayOrderCode, getOrderItemCount, getOrderTotalBreakdown } from "../utils/orderMetrics";
import { getCateringPayment, isOnlineOrder as isOnline } from "../utils/orderDetails";
import OrderDetailsDialog from "./OrderDetailsDialog";
import { PrintStickersButton } from "../../stickers";

// Deleting orders is hidden for now: a deleted order disappears from the live
// recap (Rekap New) for good. Set to true to show "Hapus Pesanan" again.
const ORDER_DELETE_ENABLED = false;

const OrderCard = ({
  order,
  onCateringPaymentAdd,
  onOrderDelete,
  isAddingCateringPayment = false,
  isDeletingOrder = false,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState(false);
  const { choosePaperWidth, paperDialog } = useReceiptPaperDialog();
  const orderCode = getDisplayOrderCode(order);
  const {
    isCatering,
    isPaid: isCateringPaid,
    statusLabel: cateringPaymentLabel,
  } = getCateringPayment(order);
  const isOnlineOrder = isOnline(order);
  const onlineBadgeLabel = order.orderPlatform || "Online";
  const totals = getOrderTotalBreakdown(order);
  const handleViewDetails = () => {
    setIsActionMenuOpen(false);
    setShowDetails(true);
  };
  const handleDeleteOrder = () => {
    setIsActionMenuOpen(false);
    setShowDeleteConfirm(true);
  };
  const handleConfirmDelete = () => {
    onOrderDelete?.();
  };
  const handlePrintReceipt = async () => {
    if (isPrintingReceipt) return;

    const paperWidth = await choosePaperWidth();
    if (!paperWidth) return;

    setIsPrintingReceipt(true);

    try {
      const didOpenPrint = await printOrderReceipt(order, { paperWidth });

      if (!didOpenPrint) {
        enqueueSnackbar("Popup diblokir. Izinkan popup untuk print receipt.", {
          variant: "warning",
        });
      }
    } finally {
      window.setTimeout(() => {
        setIsPrintingReceipt(false);
      }, 3200);
    }
  };

  return (
    <>
      <div className="w-full rounded-lg bg-[#262626] p-4">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 w-full">
            <div className="flex flex-col items-start gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[#f5f5f5] text-lg font-semibold tracking-wide">
                  {order.customerDetails.name}
                </h1>
                {isCatering && (
                  <span className="rounded-md bg-[#a79981] px-2 py-1 text-xs font-bold text-[#101010]">
                    Catering
                  </span>
                )}
                {isOnlineOrder && (
                  <span className="rounded-md bg-[#2e5b46] px-2 py-1 text-xs font-bold text-[#bdf5d3]">
                    {onlineBadgeLabel}
                  </span>
                )}
                {/* Modul 2: a bahan olahan (Nasi, ...) sold short of stock waits for the Daily Prep. */}
                {order.hppStatus === "pending" && (
                  <span
                    className="rounded-md bg-[#4a390b] px-2 py-1 text-xs font-bold text-[#f6d365]"
                    title="Terjual saat stok bahan olahan kurang. HPP ditetapkan saat Catat Masak berikutnya, atau dikunci saat hari ditutup (otomatis pukul 00.00)."
                  >
                    HPP Pending
                  </span>
                )}
              </div>
              <p className="text-[#ababab] text-sm">
                Order ID: {orderCode}
              </p>
            </div>
            <div className="relative flex flex-col sm:items-end gap-2">
              <button
                type="button"
                onClick={() => setIsActionMenuOpen((current) => !current)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#a79981]/50 text-[#a79981] transition hover:bg-[#a79981] hover:text-[#101010] disabled:cursor-not-allowed disabled:opacity-60"
                aria-label="Order actions"
                disabled={isDeletingOrder}
              >
                <MdMoreVert size={20} />
              </button>
              {isActionMenuOpen && (
                <div className="absolute right-0 top-[calc(100%+8px)] z-20 w-44 overflow-hidden rounded-lg border border-[#333] bg-[#1a1a1a] shadow-2xl shadow-black/40">
                  <button
                    type="button"
                    onClick={handleViewDetails}
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-[#f5f5f5] hover:bg-[#262626]"
                  >
                    <MdInfoOutline size={18} />
                    Lihat Detail
                  </button>
                  {ORDER_DELETE_ENABLED && (
                    <button
                      type="button"
                      onClick={handleDeleteOrder}
                      disabled={isDeletingOrder}
                      className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold text-red-400 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <MdDeleteOutline size={18} />
                      {isDeletingOrder ? "Menghapus..." : "Hapus Pesanan"}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-2 text-[#ababab] sm:flex-row sm:items-center sm:justify-between">
          <p>{formatDateAndTime(order.orderDate)}</p>
          <p>{getOrderItemCount(order)} Items</p>
        </div>
        <hr className="w-full mt-4 border-t-1 border-gray-500" />
        <div className="flex items-center justify-between mt-4">
          <h1 className="text-[#f5f5f5] text-lg font-semibold">Total</h1>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isCatering && (
              <span
                className={`rounded-md px-2 py-1 text-xs font-bold ${
                  isCateringPaid
                    ? "bg-[#2e5b46] text-[#bdf5d3]"
                    : "bg-[#5d4b24] text-[#ffe0a3]"
                }`}
              >
                {cateringPaymentLabel}
              </span>
            )}
            {/* Struck out: the nota before the QRIS fee / the platform's cut; Total is what is kept. */}
            {totals.deduction > 0 && (
              <s
                className="text-sm text-[#777]"
                title={`Sebelum potongan ${totals.deductionLabel}`}
              >
                {formatCurrency(totals.gross)}
              </s>
            )}
            <p className="text-[#f5f5f5] text-lg font-semibold">
              {formatCurrency(totals.net)}
            </p>
          </div>
        </div>
      </div>

      {paperDialog}

      {showDetails && (
        <OrderDetailsDialog
          order={order}
          onClose={() => setShowDetails(false)}
          onCateringPaymentAdd={onCateringPaymentAdd}
          isAddingCateringPayment={isAddingCateringPayment}
          actions={
            <>
              <PrintStickersButton order={order} />
              <button
                type="button"
                onClick={handlePrintReceipt}
                disabled={isPrintingReceipt}
                className="inline-flex items-center gap-2 rounded-lg bg-[#a79981] px-3 py-2 text-sm font-bold text-[#101010] transition hover:bg-[#b9aa91] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <MdPrint size={18} />
                {isPrintingReceipt ? "Printing..." : "Print"}
              </button>
            </>
          }
        />
      )}

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm overflow-hidden rounded-lg border border-[#3a2a2a] bg-[#1f1f1f] text-[#f5f5f5] shadow-2xl shadow-black/50">
            <div className="border-b border-[#333] p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-500/10 text-red-400">
                  <MdDeleteOutline size={22} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">Hapus Pesanan?</h2>
                  <p className="mt-1 text-sm text-[#ababab]">
                    Pesanan {orderCode} akan dihapus permanen dari sistem.
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2 p-4 text-sm">
              <div className="flex justify-between gap-3 text-[#ababab]">
                <span>Customer</span>
                <span className="font-semibold text-[#f5f5f5]">
                  {order.customerDetails?.name || "-"}
                </span>
              </div>
              <div className="flex justify-between gap-3 text-[#ababab]">
                <span>Total</span>
                <span className="font-semibold text-[#f5f5f5]">
                  {formatCurrency(order.bills?.totalWithTax || 0)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#333] p-4">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                disabled={isDeletingOrder}
                className="rounded-lg bg-[#2a2a2a] px-4 py-3 text-sm font-bold text-[#ababab] transition hover:bg-[#333] hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeletingOrder}
                className="rounded-lg bg-red-500 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeletingOrder ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OrderCard;
