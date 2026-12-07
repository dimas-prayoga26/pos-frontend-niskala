import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import HomePage from "../../src/features/home/pages/HomePage";
import { getJakartaDateKey } from "../../src/shared/lib/dates";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  getMenuItems: vi.fn(),
  getOrders: vi.fn(),
}));

const today = getJakartaDateKey();
const order = (id, orderDate, quantities, overrides = {}) => ({
  id,
  _id: id,
  orderId: `2601-000${id}`,
  customerDetails: { name: `Pelanggan ${id}` },
  orderType: "Offline",
  orderStatus: "Completed",
  orderDate,
  bills: { total: 10000, tax: 0, totalWithTax: 10000 },
  items: quantities.map((quantity, index) => ({ name: `Menu ${index}`, quantity, price: 1000 })),
  paymentMethod: "Cash",
  ...overrides,
});
const paid = (amount) => ({ bills: { total: amount, tax: 0, totalWithTax: amount } });

describe("home", () => {
  beforeEach(() => {
    api.getMenuItems.mockResolvedValue({ data: { data: [] } });
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          order(1, `${today} 09:00:00`, [2, 1]),
          order(2, `${today} 11:00:00`, [2]),
          order(3, "2026-01-05 09:00:00", [7]),
        ],
      },
    });
  });

  it("shows today's orders next to the items they sold", async () => {
    renderWithProviders(<HomePage />, { route: "/" });

    const card = screen.getByText("Order Hari Ini").closest("div").parentElement;
    await waitFor(() => expect(card).toHaveTextContent("2 / (5 item)"));
  });

  it("takes the QRIS fee off Total Pendapatan", async () => {
    api.getOrders.mockResolvedValue({
      data: {
        data: [
          // QRIS above Rp100.000 pays 0.7%: 150.000 - 1.050.
          order(1, `${today} 09:00:00`, [1], { ...paid(150000), paymentMethod: "QRIS" }),
          // QRIS up to Rp100.000 pays no fee.
          order(2, `${today} 10:00:00`, [1], { ...paid(50000), paymentMethod: "QRIS" }),
          order(3, `${today} 11:00:00`, [1], { ...paid(10000), paymentMethod: "Tunai" }),
          // Online: the platform settles it, its fee is already out of the total.
          order(4, `${today} 12:00:00`, [1], {
            ...paid(85000),
            orderType: "Online",
            orderPlatform: "GoFood",
            platformTax: 15000,
            paymentMethod: "GoFood",
          }),
        ],
      },
    });

    renderWithProviders(<HomePage />, { route: "/" });

    const card = screen.getByText("Total Pendapatan").closest("div").parentElement;
    // 148.950 + 50.000 + 10.000 + 85.000
    await waitFor(() => expect(card).toHaveTextContent("Rp 293.950"));
  });
});
