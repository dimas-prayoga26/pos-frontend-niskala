import { describe, expect, it } from "vitest";
import {
  getDisplayOrderCode,
  getOrderGrossRevenue,
  getOrderHppTotal,
  getOrderIncomeDeduction,
  getOrderItemHpp,
  getOrderNetRevenue,
  getOrdersGrossRevenueTotal,
  getOrderReceivedAmount,
  getOrderTotalBreakdown,
  getOrdersNetRevenueTotal,
  getOrdersHppTotal,
  isCashPayment,
  isOrderPlatformMatch,
  isQrPayment,
} from "./orderMetrics";

const menuItems = [
  { id: 7, name: "Kopi Uji", hppCost: 6000 },
  { id: 9, name: "Roti Uji", hppCost: 5000 },
];

describe("order code", () => {
  it("prefers the server code and falls back to YYMM-id", () => {
    expect(getDisplayOrderCode({ orderId: "2601-0007" })).toBe("2601-0007");
    expect(getDisplayOrderCode({ orderCode: "2601-0008" })).toBe("2601-0008");
    expect(getDisplayOrderCode({ id: 12, orderDate: "2026-01-05 10:00:00" })).toBe("2601-0012");
    expect(getDisplayOrderCode({ id: 3, orderDate: "bad" })).toBe("0003");
  });
});

describe("received amount", () => {
  it("counts the full total except for unpaid DP catering", () => {
    const bills = { totalWithTax: 500000, dp: 150000 };
    expect(getOrderReceivedAmount({ bills })).toBe(500000);
    expect(getOrderReceivedAmount({ bills, cateringDetails: { paymentPlan: "Full" } })).toBe(500000);
    expect(
      getOrderReceivedAmount({ bills, cateringDetails: { paymentPlan: "DP", isPaid: true, dp: 200000 } })
    ).toBe(500000);
    expect(
      getOrderReceivedAmount({ bills, cateringDetails: { paymentPlan: "DP", isPaid: false, dp: 200000 } })
    ).toBe(200000);
    expect(getOrderReceivedAmount({ bills, cateringDetails: { paymentPlan: "DP" } })).toBe(150000);
    expect(getOrderReceivedAmount(null)).toBe(0);
  });
});

describe("revenue breakdown", () => {
  it("rebuilds gross and net revenue from platform and QRIS deductions", () => {
    const onlineQrisOrder = {
      orderType: "Online",
      orderPlatform: "ShopeeFood",
      platformTax: 10000,
      paymentMethod: "QRIS",
      bills: { totalWithTax: 90000 },
    };
    // Before October 2026 every in-store QRIS payment paid 0.7%.
    const offlineQrisOrder = {
      orderType: "Offline",
      paymentMethod: "QRIS",
      orderDate: "2026-09-15 10:00:00",
      bills: { totalWithTax: 100000 },
    };
    const cashOrder = {
      orderType: "Offline",
      paymentMethod: "Tunai",
      bills: { totalWithTax: 50000 },
    };

    expect(getOrderGrossRevenue(onlineQrisOrder)).toBe(100000);
    expect(getOrderIncomeDeduction(onlineQrisOrder)).toBe(10000);
    expect(getOrderNetRevenue(onlineQrisOrder)).toBe(90000);
    expect(getOrderIncomeDeduction(offlineQrisOrder)).toBe(0);
    expect(getOrderNetRevenue(offlineQrisOrder)).toBe(100000);
    expect(getOrdersGrossRevenueTotal([onlineQrisOrder, cashOrder])).toBe(150000);
    expect(getOrdersNetRevenueTotal([onlineQrisOrder, offlineQrisOrder, cashOrder])).toBe(240000);
  });

  it("charges QRIS 0.7% only above Rp100.000", () => {
    const qris = (totalWithTax, orderDate) => ({
      orderType: "Offline",
      paymentMethod: "QRIS",
      orderDate,
      bills: { totalWithTax },
    });

    expect(getOrderIncomeDeduction(qris(100000, "2026-10-05 09:00:00"))).toBe(0);
    expect(getOrderIncomeDeduction(qris(45000, "2026-10-01 00:05:00"))).toBe(0);
    expect(getOrderIncomeDeduction(qris(150000, "2026-10-05 09:00:00"))).toBe(1050);
    expect(getOrderNetRevenue(qris(150000, "2026-10-05 09:00:00"))).toBe(148950);
    // Of any day.
    expect(getOrderIncomeDeduction(qris(50000, "2026-09-30 23:30:00"))).toBe(0);
    expect(getOrderIncomeDeduction(qris(150000, "2026-09-30 23:30:00"))).toBe(1050);
  });

  it("uses the QRIS fee saved with the nota, the rule only for a DP not yet paid in full", () => {
    // Saved at another rate than today's 0.7%: the nota keeps its own fee.
    const saved = {
      orderType: "Offline",
      paymentMethod: "QRIS",
      orderDate: "2026-12-09 17:22:29",
      bills: { totalWithTax: 294000, qrisFee: 1470, netTotal: 292530 },
    };
    expect(getOrderIncomeDeduction(saved)).toBe(1470);
    expect(getOrderNetRevenue(saved)).toBe(292530);
    expect(getOrderTotalBreakdown(saved)).toMatchObject({ gross: 294000, net: 292530, deductionLabel: "QRIS" });
    // A saved fee of 0 (up to Rp100.000) stays 0.
    expect(getOrderIncomeDeduction({ ...saved, bills: { totalWithTax: 46000, qrisFee: 0 } })).toBe(0);

    // A catering DP: 0.7% of what came in so far.
    const dp = {
      ...saved,
      bills: { totalWithTax: 500000, qrisFee: 3500, dp: 200000 },
      cateringDetails: { paymentPlan: "DP", isPaid: false, dp: 200000 },
    };
    expect(getOrderIncomeDeduction(dp)).toBe(1400);
  });

  it("normalizes payment and platform labels for reporting", () => {
    expect(isCashPayment("Tunai")).toBe(true);
    expect(isCashPayment("cash")).toBe(true);
    expect(isQrPayment("QRIS")).toBe(true);
    expect(isQrPayment("Manual QR Payment")).toBe(true);
    expect(isOrderPlatformMatch({ orderPlatform: "Shopee Food" }, "shopeefood")).toBe(true);
  });
});

describe("HPP", () => {
  it("uses the HPP snapshot stored on the order item first", () => {
    expect(getOrderItemHpp({ hppCost: 4200, name: "Kopi Uji" }, menuItems)).toBe(4200);
    expect(getOrderItemHpp({ hpp_cost: "3100" }, menuItems)).toBe(3100);
  });

  it("falls back to the menu HPP by id, cart key or name, else 0", () => {
    expect(getOrderItemHpp({ sourceMenuItemId: 7 }, menuItems)).toBe(6000);
    expect(getOrderItemHpp({ id: "3-7-Large" }, menuItems)).toBe(6000);
    expect(getOrderItemHpp({ menuItemId: 9 }, menuItems)).toBe(5000);
    expect(getOrderItemHpp({ name: " roti uji " }, menuItems)).toBe(5000);
    expect(getOrderItemHpp({ name: "Tidak Ada" }, menuItems)).toBe(0);
  });

  it("multiplies by quantity and sums across orders", () => {
    const order = {
      items: [
        { sourceMenuItemId: 7, quantity: 2 },
        { hppCost: 1000, quantity: -1 },
        { menuItemId: 9, quantity: "3" },
      ],
    };
    expect(getOrderHppTotal(order, menuItems)).toBe(27000);
    expect(getOrdersHppTotal([order, { items: [] }, {}], menuItems)).toBe(27000);
  });
});
