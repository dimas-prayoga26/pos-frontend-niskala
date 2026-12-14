import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import OrderDetailsDialog from "../../src/features/orders/components/OrderDetailsDialog";
import { renderWithProviders } from "../renderWithProviders";

describe("Order Details totals", () => {
  it("shows no Tax line, only the Total", () => {
    renderWithProviders(
      <OrderDetailsDialog
        order={{
          id: 1,
          orderId: "2612-0002",
          customerDetails: { name: "Guest" },
          orderType: "Offline",
          paymentMethod: "Tunai",
          bills: { total: 26000, tax: 0, totalWithTax: 26000 },
          items: [{ id: "1-11", name: "Kopi Susu", quantity: 1, price: 26000 }],
        }}
        onClose={() => {}}
      />
    );

    expect(screen.queryByText("Tax")).not.toBeInTheDocument();
    expect(screen.getByText("Total")).toBeInTheDocument();
  });
});
