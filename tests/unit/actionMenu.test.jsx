import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ActionMenu from "../../src/shared/ui/ActionMenu";
import { filterStockItems, getMerkNamesByStockItem } from "../../src/features/inventory/utils/stockItems";

const rect = (top, bottom, right) => ({ top, bottom, right, left: right - 36, width: 36, height: bottom - top });

describe("ActionMenu", () => {
  afterEach(() => vi.restoreAllMocks());

  it("opens on ⋮, runs the picked action and closes", () => {
    const onEdit = vi.fn();
    const onDelete = vi.fn();
    render(
      <ActionMenu
        label="Aksi Gula"
        items={[
          { label: "Edit", onClick: onEdit },
          { label: "Hapus", onClick: onDelete, danger: true },
        ]}
      />
    );
    const button = screen.getByRole("button", { name: "Aksi Gula" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.click(button);
    const menu = screen.getByRole("menu", { name: "Aksi Gula" });
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Edit", "Hapus"]);
    // Keyboard users land on the first action.
    expect(within(menu).getByRole("menuitem", { name: "Edit" })).toHaveFocus();
    expect(within(menu).getByRole("menuitem", { name: "Hapus" }).className).toContain("text-red-400");

    fireEvent.click(within(menu).getByRole("menuitem", { name: "Hapus" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onEdit).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes on a click outside, Escape, scroll or a second ⋮", () => {
    render(
      <div>
        <p>di luar</p>
        <ActionMenu label="Aksi Gula" items={[{ label: "Edit", onClick: vi.fn() }]} />
      </div>
    );
    const button = screen.getByRole("button", { name: "Aksi Gula" });

    fireEvent.click(button);
    fireEvent.mouseDown(screen.getByText("di luar"));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.click(button);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    fireEvent.click(button);
    fireEvent.scroll(window);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.click(button);
    fireEvent.mouseDown(button);
    fireEvent.click(button);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("opens under ⋮, or above it when the screen ends below", () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(120);
    render(<ActionMenu label="Aksi Gula" items={[{ label: "Edit", onClick: vi.fn() }]} />);
    const button = screen.getByRole("button", { name: "Aksi Gula" });

    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(rect(100, 136, 500));
    fireEvent.click(button);
    expect(screen.getByRole("menu").style.top).toBe("142px");
    // Right edges line up: 500 - 176.
    expect(screen.getByRole("menu").style.left).toBe("324px");
    fireEvent.click(button);

    vi.spyOn(button, "getBoundingClientRect").mockReturnValue(rect(700, 736, 500));
    fireEvent.click(button);
    // 700 - 6 - 120.
    expect(screen.getByRole("menu").style.top).toBe("574px");
  });

  it("shows nothing without actions", () => {
    const { container } = render(<ActionMenu label="Aksi Gula" items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("merk per bahan baku", () => {
  it("joins the merk each bahan was bought in", () => {
    const merks = [
      { id: 1, name: "Greenfields", rawItemIds: [1], supplyItemIds: [] },
      { id: 2, name: "Sasa", rawItemIds: [], supplyItemIds: [4] },
      { id: 3, name: "Ultra", rawItemIds: [1, 3], supplyItemIds: [] },
    ];
    const names = getMerkNamesByStockItem(merks);
    expect(names.get("1")).toBe("Greenfields, Ultra");
    expect(names.get("3")).toBe("Ultra");
    // Perlengkapan ids are not bahan baku.
    expect(names.has("4")).toBe(false);
    expect(getMerkNamesByStockItem(undefined).size).toBe(0);
  });

  it("finds a bahan by its merk", () => {
    const items = [
      { id: 1, name: "Susu", merk: "Greenfields, Ultra" },
      { id: 2, name: "Gula", merk: "" },
    ];
    expect(filterStockItems(items, "ultra").map((item) => item.name)).toEqual(["Susu"]);
  });
});
