import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import OrderDetailsDialog from "../../src/features/orders/components/OrderDetailsDialog";
import { renderWithProviders } from "../renderWithProviders";

const order = (amount, extra = {}) => ({
  id: 1,
  orderId: "2612-0001",
  customerDetails: { name: "Guest" },
  orderType: "Offline",
  orderDate: "2026-12-07 10:00:00",
  paymentMethod: "QRIS",
  bills: { total: amount, tax: 0, totalWithTax: amount },
  items: [{ id: "1-1", name: "Kopi", quantity: 1, price: amount }],
  ...extra,
});

// "Label  Rp x" rows of the totals at the bottom of Order Details.
const row = (label) => screen.getByText(label, { selector: "span" }).parentElement;
const renderOrder = (value) => renderWithProviders(<OrderDetailsDialog order={value} onClose={() => {}} />);

describe("Order Details fees", () => {
  it("takes no QRIS fee up to Rp100.000", () => {
    renderOrder(order(100000));

    expect(row("Biaya QRIS")).toHaveTextContent(/^Biaya QRISRp\s0$/);
    expect(row("Total")).toHaveTextContent(/Rp\s100\.000$/);
    expect(screen.queryByText("Tax")).not.toBeInTheDocument();
    expect(screen.queryByText("Biaya Platform")).not.toBeInTheDocument();
  });

  it("takes 0.7% from Rp100.001", () => {
    const { unmount } = renderOrder(order(100001));
    expect(row("Biaya QRIS")).toHaveTextContent(/-Rp\s700$/);
    expect(row("Total")).toHaveTextContent(/Rp\s99\.301$/);
    unmount();

    renderOrder(order(150000));
    expect(row("Biaya QRIS")).toHaveTextContent(/-Rp\s1\.050$/);
    expect(row("Total")).toHaveTextContent(/Rp\s148\.950$/);
  });

  it("keeps Biaya Platform for online orders and shows no fee for cash", () => {
    const { unmount } = renderOrder(
      order(19064, {
        orderType: "Online",
        orderPlatform: "ShopeeFood",
        platformTax: 16936,
        paymentMethod: "ShopeeFood",
        bills: { total: 36000, tax: 0, totalWithTax: 19064 },
      })
    );
    expect(row("Biaya Platform")).toHaveTextContent(/-Rp\s16\.936$/);
    expect(row("Total")).toHaveTextContent(/Rp\s19\.064$/);
    expect(screen.queryByText("Biaya QRIS")).not.toBeInTheDocument();
    expect(screen.queryByText("Tax")).not.toBeInTheDocument();
    unmount();

    renderOrder(order(40000, { paymentMethod: "Tunai" }));
    expect(screen.queryByText("Biaya QRIS")).not.toBeInTheDocument();
    expect(screen.queryByText("Tax")).not.toBeInTheDocument();
    expect(row("Total")).toHaveTextContent(/Rp\s40\.000$/);
  });

  it("shows no Tax row, even for a nota that was taxed", () => {
    renderOrder(order(16500, { paymentMethod: "Tunai", bills: { total: 15000, tax: 1500, totalWithTax: 16500 } }));

    expect(screen.queryByText("Tax")).not.toBeInTheDocument();
    expect(row("Total")).toHaveTextContent(/Rp\s16\.500$/);
  });
});
