// What the order card and its Order Details both show.

export const isOnlineOrder = (order) =>
  order?.orderType === "Online" || (Number(order?.bills?.onlineOrderCharge) || 0) > 0;

// A catering order's payment: billed, paid (all of it unless paid by DP, then
// what came in so far), what is left and its labels.
export const getCateringPayment = (order) => {
  const details = order?.cateringDetails;
  const total = Number(order?.bills?.totalWithTax) || 0;
  const paid =
    details?.paymentPlan !== "DP" ? total : Number(details?.dp ?? order?.bills?.dp ?? 0) || 0;
  const remaining = Math.max(total - paid, 0);
  const isPaid = Boolean(details) && remaining === 0;

  return {
    isCatering: Boolean(details),
    total,
    paid,
    remaining,
    isPaid,
    statusLabel: isPaid ? "Lunas" : "Belum Lunas",
    paidLabel: details?.paymentPlan === "DP" && remaining > 0 ? "DP" : "Dibayar",
  };
};
