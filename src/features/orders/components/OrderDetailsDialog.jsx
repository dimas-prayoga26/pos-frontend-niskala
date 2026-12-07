import { useState } from "react";
import { formatCurrency } from "../../../shared/lib/format";
import { formatJakartaReceiptDate } from "../../../shared/lib/dates";
import { bundleChoicesText } from "../../pos/utils/bundleChoices";
import { getDisplayOrderCode, getOrderItemCount, getOrderTotalBreakdown } from "../utils/orderMetrics";
import { getCateringPayment, isOnlineOrder } from "../utils/orderDetails";

const getOrderVariantText = (variant) => {
  const parts = String(variant ?? "")
    .split("/")
    .map((part) => part.trim())
    .filter(Boolean);

  return parts.find((part) => /^(cold|hot|ice|iced|dingin|panas)$/i.test(part)) || "";
};

// Order Details of a saved order: who, how it was paid and what was ordered.
// actions: buttons beside Close (the Orders page puts Print there). With
// onCateringPaymentAdd, a catering order not paid in full takes a payment.
const OrderDetailsDialog = ({ order, onClose, actions = null, onCateringPaymentAdd, isAddingCateringPayment = false }) => {
  const [paymentAmount, setPaymentAmount] = useState("");
  const orderCode = getDisplayOrderCode(order);
  const cateringDetails = order.cateringDetails;
  const catering = getCateringPayment(order);
  const isOnline = isOnlineOrder(order);
  const platformFee = Number(order.platformTax || 0);
  // Total is what is kept: after the platform's cut or the QRIS fee.
  const totals = getOrderTotalBreakdown(order);
  const canAddCateringPayment = Boolean(onCateringPaymentAdd) && catering.isCatering && catering.remaining > 0;

  const handleSubmitPayment = (event) => {
    event.preventDefault();

    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;

    onCateringPaymentAdd(amount);
    setPaymentAmount("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-details-title"
        className="w-full max-w-lg rounded-lg bg-[#1f1f1f] text-[#f5f5f5] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#333] p-4">
          <div>
            <h2 id="order-details-title" className="text-xl font-bold">
              Order Details
            </h2>
            <p className="mt-1 text-sm text-[#ababab]">
              {order.customerDetails?.name} / {getOrderItemCount(order)} Items
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#2a2a2a] px-3 py-2 text-sm text-[#ababab] hover:text-white"
            >
              Close
            </button>
          </div>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-4">
          <div className="mb-4 grid grid-cols-1 gap-2 text-sm text-[#ababab] sm:grid-cols-2">
            <p>
              <span className="text-[#f5f5f5]">Order ID:</span> {orderCode}
            </p>
            {order.customerDetails?.phone && (
              <p>
                <span className="text-[#f5f5f5]">No. HP:</span> {order.customerDetails.phone}
              </p>
            )}
            {catering.isCatering && (
              <p>
                <span className="text-[#f5f5f5]">Jenis Order:</span> Catering
              </p>
            )}
            <p>
              <span className="text-[#f5f5f5]">Order Type:</span> {isOnline ? "Online" : order.orderType || "-"}
            </p>
            {isOnline && (
              <p>
                <span className="text-[#f5f5f5]">Platform:</span> {order.orderPlatform || "-"}
              </p>
            )}
            <p>
              <span className="text-[#f5f5f5]">Payment:</span> {order.paymentMethod || "-"}
            </p>
            {cateringDetails && (
              <>
                <p>
                  <span className="text-[#f5f5f5]">Instansi:</span> {cateringDetails.institution || "-"}
                </p>
                <p>
                  <span className="text-[#f5f5f5]">No. WA:</span> {cateringDetails.whatsapp || "-"}
                </p>
                <p>
                  <span className="text-[#f5f5f5]">Tanggal Acara:</span>{" "}
                  {formatJakartaReceiptDate(cateringDetails.eventDate)}
                </p>
                <p>
                  <span className="text-[#f5f5f5]">Jam Kirim:</span> {cateringDetails.deliveryTime || "-"}
                </p>
                <p>
                  <span className="text-[#f5f5f5]">Status Bayar:</span> {catering.statusLabel}
                </p>
              </>
            )}
          </div>
          {/* Orders made before catatan moved onto each menu kept one for the nota. */}
          {order.note && (
            <div className="mb-4 rounded-lg bg-[#262626] p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#a79981]">Catatan Pesanan</p>
              <p className="mt-2 text-sm text-[#d4d4d4]">{order.note}</p>
            </div>
          )}
          {cateringDetails?.note && (
            <div className="mb-4 rounded-lg bg-[#262626] p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#a79981]">Catatan Catering</p>
              <p className="mt-2 text-sm text-[#d4d4d4]">{cateringDetails.note}</p>
            </div>
          )}
          {catering.isCatering && (
            <div className="mb-4 rounded-lg border border-[#333] bg-[#262626] p-3">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#a79981]">Pembayaran Catering</p>
                  {canAddCateringPayment && (
                    <p className="mt-1 text-xs text-[#ababab]">Catat pembayaran masuk untuk order ini.</p>
                  )}
                </div>
                <span
                  className={`rounded-md px-2 py-1 text-xs font-bold ${
                    catering.isPaid ? "bg-[#2e5b46] text-[#bdf5d3]" : "bg-[#5d4b24] text-[#ffe0a3]"
                  }`}
                >
                  {catering.statusLabel}
                </span>
              </div>

              <div className="space-y-2 text-sm">
                <div className="flex justify-between gap-3 text-[#ababab]">
                  <span>Total Tagihan</span>
                  <span className="font-semibold text-[#f5f5f5]">{formatCurrency(catering.total)}</span>
                </div>
                <div className="flex justify-between gap-3 text-[#ababab]">
                  <span>{catering.paidLabel}</span>
                  <span>{formatCurrency(catering.paid)}</span>
                </div>
                <div className="flex justify-between gap-3 text-[#ababab]">
                  <span>Sisa Pembayaran</span>
                  <span className="font-bold text-[#f5f5f5]">{formatCurrency(catering.remaining)}</span>
                </div>
              </div>

              {canAddCateringPayment && (
                <form onSubmit={handleSubmitPayment} className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
                  <label className="block text-sm font-semibold text-[#ababab]">
                    Input Pembayaran
                    <div className="mt-2 flex overflow-hidden rounded-lg bg-[#1f1f1f]">
                      <span className="flex items-center px-4 text-sm font-bold text-[#a79981]">Rp</span>
                      <input
                        value={paymentAmount}
                        onChange={(event) => setPaymentAmount(event.target.value)}
                        type="number"
                        min="1"
                        max={catering.remaining}
                        placeholder="100000"
                        className="w-full bg-transparent py-3 pr-4 text-sm text-[#f5f5f5] outline-none"
                      />
                    </div>
                  </label>
                  <button
                    type="submit"
                    disabled={isAddingCateringPayment}
                    className="self-end rounded-lg bg-[#a79981] px-4 py-3 text-sm font-bold text-[#101010] transition hover:bg-[#b9aa91] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isAddingCateringPayment ? "Menyimpan..." : "Simpan"}
                  </button>
                </form>
              )}
            </div>
          )}
          <div className="space-y-3">
            {(order.items || []).map((item, index) => (
              <div key={item._id || item.id || index} className="rounded-lg bg-[#262626] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-[#f5f5f5]">{item.name}</h3>
                    <p className="mt-1 text-xs text-[#ababab]">
                      Qty: {item.quantity}
                      {getOrderVariantText(item.variant) ? ` / Pilihan: ${getOrderVariantText(item.variant)}` : ""}
                      {item.note && (
                        <>
                          {" / "}
                          <span className="text-[#f6d365]">Catatan: {item.note}</span>
                        </>
                      )}
                    </p>
                    {item.bundleChoices?.length > 0 && (
                      <p className="mt-1 text-xs text-[#ababab]">Isi: {bundleChoicesText(item.bundleChoices)}</p>
                    )}
                    {(item.ingredientSwaps || []).map((swap) => (
                      <p key={swap.toSemiItemId || swap.toName} className="mt-1 text-xs text-[#d6c7ae]">
                        Pilihan: {swap.toName}
                      </p>
                    ))}
                    {item.discountPercent > 0 && (
                      <p className="mt-1 text-xs text-emerald-300">Diskon {item.discountPercent}%</p>
                    )}
                    {item.addOns?.length > 0 && (
                      <p className="mt-1 text-xs text-[#a79981]">
                        Add-ons: {item.addOns.map((addOn) => addOn.name).join(", ")}
                      </p>
                    )}
                  </div>
                  <p className="font-semibold text-[#f5f5f5]">{formatCurrency(item.price)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-[#333] p-4">
          <div className="flex justify-between text-sm text-[#ababab]">
            <span>Subtotal</span>
            <span>{formatCurrency(order.bills?.total)}</span>
          </div>
          {(Number(order.bills?.onlineOrderCharge) || 0) > 0 && (
            <div className="mt-2 flex justify-between text-sm text-[#ababab]">
              <span>Online</span>
              <span>{formatCurrency(order.bills.onlineOrderCharge)}</span>
            </div>
          )}
          {/* No menu is taxed now: Tax shows only on a nota that has one. */}
          {(Number(order.bills?.tax) || 0) > 0 && (
            <div className="mt-2 flex justify-between text-sm text-[#ababab]">
              <span>Tax</span>
              <span>{formatCurrency(order.bills.tax)}</span>
            </div>
          )}
          {platformFee > 0 && (
            <div className="mt-2 flex justify-between text-sm text-[#ababab]">
              <span>Biaya Platform</span>
              <span>-{formatCurrency(platformFee)}</span>
            </div>
          )}
          {/* QRIS: free up to Rp100.000, 0.7% above it. */}
          {totals.isQris && (
            <div className="mt-2 flex justify-between text-sm text-[#ababab]">
              <span>Biaya QRIS</span>
              <span>
                {totals.qrisDeduction > 0 ? `-${formatCurrency(totals.qrisDeduction)}` : formatCurrency(0)}
              </span>
            </div>
          )}
          <div className="mt-3 flex justify-between text-lg font-bold text-[#f5f5f5]">
            <span>Total</span>
            <span>{formatCurrency(totals.net)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderDetailsDialog;
