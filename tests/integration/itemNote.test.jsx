import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import MenuPage from "../../src/features/pos/pages/MenuPage";
import OrderDetailsDialog from "../../src/features/orders/components/OrderDetailsDialog";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  addOrder: vi.fn(),
  getCategories: vi.fn(),
  getMenuItems: vi.fn(),
  getOrderPlatforms: vi.fn(),
}));

describe("Catatan per menu", () => {
  beforeEach(() => {
    // jsdom has no scrolling; the cart scrolls to its newest line.
    Element.prototype.scrollTo ??= () => {};
    api.getCategories.mockResolvedValue({ data: { data: [{ id: 1, name: "Coffee" }] } });
    api.getMenuItems.mockResolvedValue({
      data: {
        data: [
          { id: 11, categoryId: 1, name: "Kopi Susu", price: 18000, regularPrice: 18000 },
          { id: 12, categoryId: 1, name: "Es Teh", price: 8000, regularPrice: 8000 },
        ],
      },
    });
    api.getOrderPlatforms.mockResolvedValue({ data: { data: [] } });
    api.addOrder.mockReset();
    api.addOrder.mockReturnValue(new Promise(() => {}));
  });

  it("adds a catatan to each menu ordered with + Catatan, instead of one for the nota", async () => {
    renderWithProviders(<MenuPage />, { route: "/menu" });
    await screen.findAllByText("Kopi Susu");
    const plusButtons = screen.getAllByRole("button", { name: "+" });
    fireEvent.click(plusButtons[0]);
    fireEvent.click(plusButtons[1]);

    expect(screen.queryByText(/Catatan Pesanan/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tambah catatan Kopi Susu" }));
    const kopiNote = screen.getByRole("textbox", { name: "Catatan Kopi Susu" });
    expect(kopiNote).toHaveFocus();
    fireEvent.change(kopiNote, { target: { value: "less sugar" } });
    fireEvent.blur(kopiNote);
    expect(screen.getByRole("textbox", { name: "Catatan Kopi Susu" })).toHaveValue("less sugar");

    // Opened and left empty: back to the button.
    fireEvent.click(screen.getByRole("button", { name: "Tambah catatan Es Teh" }));
    fireEvent.blur(screen.getByRole("textbox", { name: "Catatan Es Teh" }));
    expect(screen.getByRole("button", { name: "Tambah catatan Es Teh" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tunai" }));
    fireEvent.click(screen.getByRole("button", { name: "Place Order" }));

    await waitFor(() => expect(api.addOrder).toHaveBeenCalledTimes(1));
    const sent = api.addOrder.mock.calls[0][0];
    expect(sent).not.toHaveProperty("note");
    expect(sent.items.map((item) => [item.name, item.note || ""])).toEqual([
      ["Kopi Susu", "less sugar"],
      ["Es Teh", ""],
    ]);
  });

  it("splits portions of one menu (Pisah) so each gets its own catatan, all sent as lines", async () => {
    renderWithProviders(<MenuPage />, { route: "/menu" });
    await screen.findAllByText("Kopi Susu");
    const kopiPlus = screen.getAllByRole("button", { name: "+" })[0];
    for (let i = 0; i < 4; i += 1) fireEvent.click(kopiPlus);

    for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getByRole("button", { name: "Pisah 1 Kopi Susu" }));
    expect(screen.queryByRole("button", { name: "Pisah 1 Kopi Susu" })).not.toBeInTheDocument();

    const notes = ["less sugar", "tanpa es", "extra shot", ""];
    screen.getAllByRole("button", { name: "Tambah catatan Kopi Susu" }).forEach((button, index) => {
      if (!notes[index]) return;
      fireEvent.click(button);
      const field = screen.getAllByRole("textbox", { name: "Catatan Kopi Susu" }).find((input) => !input.value);
      fireEvent.change(field, { target: { value: notes[index] } });
      fireEvent.blur(field);
    });

    // The card counts every line of the menu; + goes to the one without a catatan.
    expect(screen.getByDisplayValue("4")).toBeInTheDocument();
    fireEvent.click(kopiPlus);
    expect(screen.getByDisplayValue("5")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tunai" }));
    fireEvent.click(screen.getByRole("button", { name: "Place Order" }));

    await waitFor(() => expect(api.addOrder).toHaveBeenCalledTimes(1));
    const sent = api.addOrder.mock.calls[0][0];
    expect(sent.items.map((item) => [item.sourceMenuItemId, item.quantity, item.note || ""])).toEqual([
      [11, 1, "less sugar"],
      [11, 1, "tanpa es"],
      [11, 1, "extra shot"],
      [11, 2, ""],
    ]);
  });

  it("shows each menu's catatan in Order Details, and an old order's catatan for the nota", () => {
    const order = {
      id: 1,
      orderId: "2612-0001",
      customerDetails: { name: "Guest" },
      orderType: "Offline",
      paymentMethod: "Tunai",
      bills: { total: 26000, tax: 0, totalWithTax: 26000 },
      items: [
        { id: "1-11", name: "Kopi Susu", quantity: 1, price: 18000, note: "less sugar" },
        { id: "1-12", name: "Es Teh", quantity: 1, price: 8000, note: "" },
      ],
    };

    const { unmount } = renderWithProviders(<OrderDetailsDialog order={order} onClose={() => {}} />);
    // On the Qty line: "Qty: 1 / Catatan: less sugar".
    expect(screen.getByText("Catatan: less sugar").closest("p")).toHaveTextContent("Qty: 1 / Catatan: less sugar");
    expect(screen.getAllByText(/^Catatan:/)).toHaveLength(1);
    expect(screen.queryByText("Catatan Pesanan")).not.toBeInTheDocument();
    unmount();

    renderWithProviders(<OrderDetailsDialog order={{ ...order, note: "dibungkus terpisah" }} onClose={() => {}} />);
    expect(screen.getByText("Catatan Pesanan")).toBeInTheDocument();
    expect(screen.getByText("dibungkus terpisah")).toBeInTheDocument();
  });
});
