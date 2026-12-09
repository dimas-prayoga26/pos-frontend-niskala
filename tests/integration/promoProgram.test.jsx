import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../../src/https/index";
import { MemberStampCard, PromoProgramSettings, SettingsManagement } from "../../src/features/settings";
import { renderWithProviders } from "../renderWithProviders";

vi.mock("../../src/https/index", async (importOriginal) => ({
  ...(await importOriginal()),
  addLoyaltyReward: vi.fn(),
  deleteLoyaltyReward: vi.fn(),
  getLoyaltyMembers: vi.fn(),
  getLoyaltyProgram: vi.fn(),
  getLoyaltyRedemptions: vi.fn(),
  getLoyaltyStamps: vi.fn(),
  getMenuItems: vi.fn(),
  getOrder: vi.fn(),
  getOrderPlatforms: vi.fn(),
  resetLoyaltyMemberPin: vi.fn(),
  updateLoyaltyProgram: vi.fn(),
  updateLoyaltyReward: vi.fn(),
}));

const asAdmin = { user: { _id: 1, name: "Admin", email: "a", phone: "1", role: "Admin", isAuth: true } };
const asCashier = { user: { _id: 2, name: "Kasir", email: "k", phone: "2", role: "Cashier", isAuth: true } };
const program = (overrides = {}) => ({
  code: "stamp_card",
  name: "Stamp Card",
  active: true,
  rules: { min_order_total: 100000, stamps_per_card: 10, max_stamps_per_day: 1 },
  rewards: [
    { id: 1, stamps: 5, label: "Minuman gratis", short: "Minuman", active: true, promo_menu_item_id: null },
    { id: 2, stamps: 10, label: "Makanan gratis", short: "Makanan", active: true, promo_menu_item_id: 60 },
  ],
  // The outlet this POS's loyalty key is for.
  outlet: { code: "PUSAT", name: "Outlet Pusat", is_hq: true },
  ...overrides,
});
const answer = (data) => ({ data: { success: true, data } });
// Menu → Kategori Promo: two Hadiah Stamp Card, one Paket biasa.
const MENUS = [
  { id: 50, name: "Loyalty Minuman Gratis", isLoyaltyPromo: true },
  { id: 60, name: "Loyalty Makanan Gratis", isLoyaltyPromo: true },
  { id: 40, name: "Paket Hemat", isLoyaltyPromo: false },
];

// Dashboard → Menu → Promo, above the promos (tests/integration/dashboard.test.jsx).
const openProgramPromo = async () => {
  renderWithProviders(<PromoProgramSettings />, { preloadedState: asAdmin });
  return screen.findByRole("region", { name: "Stamp Card" });
};

describe("program promo", () => {
  beforeEach(() => {
    api.getOrderPlatforms.mockResolvedValue({ data: { data: [] } });
    api.getLoyaltyProgram.mockResolvedValue(answer(program()));
    api.getMenuItems.mockResolvedValue({ data: { data: MENUS } });
    api.updateLoyaltyProgram.mockReset();
    api.updateLoyaltyReward.mockReset();
  });

  it("is not under Pengaturan", () => {
    for (const preloadedState of [asAdmin, asCashier]) {
      const { unmount } = renderWithProviders(<SettingsManagement />, { preloadedState });
      expect(screen.queryByRole("button", { name: "Stamp Card" })).not.toBeInTheDocument();
      unmount();
    }
  });

  it("shows the stamp card, a summary of its rules and its rewards, one switch for the whole card", async () => {
    const card = await openProgramPromo();

    expect(within(card).getByRole("switch", { name: "Stamp Card" })).toHaveAttribute("aria-checked", "true");
    expect(
      within(card).getByText("1 stamp per nota ≥ Rp 100.000 di luar bundling · maks 1 stamp/hari · 10 stamp per kartu", {
        normalizer: (text) => text.replace(/\s/g, " "),
      })
    ).toBeInTheDocument();
    const rewards = within(within(card).getByRole("list", { name: "Hadiah" })).getAllByRole("listitem");
    expect(rewards.map((row) => row.getAttribute("aria-label"))).toEqual([
      "Stamp ke-5 · Minuman gratis",
      "Stamp ke-10 · Makanan gratis",
    ]);
    // A reward is switched off in its Ubah stamp form, not in its row.
    expect(within(card).getAllByRole("switch").map((toggle) => toggle.getAttribute("aria-label"))).toEqual(["Stamp Card"]);
    // The rules' fields only after Ubah aturan.
    expect(within(card).queryByRole("form", { name: "Aturan Stamp Card" })).not.toBeInTheDocument();
  });

  it("shows the menu each reward gives, set from its row (Atur menu)", async () => {
    const card = await openProgramPromo();

    expect(await within(card).findByText("Loyalty Makanan Gratis")).toBeInTheDocument();
    expect(within(card).getByLabelText("Menu hadiah Stamp ke-10 · Makanan gratis")).toHaveTextContent(
      "Loyalty Makanan Gratis"
    );
    expect(within(card).getByLabelText("Menu hadiah Stamp ke-5 · Minuman gratis")).toHaveTextContent("Belum ada menu");
    expect(within(card).queryByRole("combobox")).not.toBeInTheDocument();
    expect(within(card).getByText("Klik Atur menu pada hadiah yang belum ada menunya.")).toBeInTheDocument();
  });

  it("makes the menu of a reward that has none from its row (Atur menu)", async () => {
    const onCreateMenu = vi.fn();
    renderWithProviders(<PromoProgramSettings onEditMenu={vi.fn()} onCreateMenu={onCreateMenu} />, {
      preloadedState: asAdmin,
    });
    const card = await screen.findByRole("region", { name: "Stamp Card" });

    // Stamp 10 has its menu: Ubah menu only.
    expect(
      await within(card).findByRole("button", { name: "Ubah menu hadiah Stamp ke-10 · Makanan gratis" })
    ).toBeInTheDocument();
    expect(
      within(card).queryByRole("button", { name: "Atur menu hadiah Stamp ke-10 · Makanan gratis" })
    ).not.toBeInTheDocument();
    const button = within(card).getByRole("button", { name: "Atur menu hadiah Stamp ke-5 · Minuman gratis" });
    expect(button).toHaveTextContent("+ Atur menu");
    fireEvent.click(button);
    expect(onCreateMenu).toHaveBeenCalledWith(1);
  });

  it("opens a reward's menu from its row (Ubah menu)", async () => {
    const onEditMenu = vi.fn();
    renderWithProviders(<PromoProgramSettings onEditMenu={onEditMenu} />, { preloadedState: asAdmin });
    const card = await screen.findByRole("region", { name: "Stamp Card" });

    // Stamp 5 has no menu yet: nothing to open.
    expect(within(card).queryByRole("button", { name: "Ubah menu hadiah Stamp ke-5 · Minuman gratis" })).not.toBeInTheDocument();
    const button = within(card).getByRole("button", { name: "Ubah menu hadiah Stamp ke-10 · Makanan gratis" });
    expect(button).toHaveTextContent("Ubah menu");
    fireEvent.click(button);
    expect(onEditMenu).toHaveBeenCalledWith(60);
  });

  it("says nothing more once every reward has its menu", async () => {
    const linked = program();
    linked.rewards[0] = { ...linked.rewards[0], promo_menu_item_id: 50 };
    api.getLoyaltyProgram.mockResolvedValue(answer(linked));
    const card = await openProgramPromo();

    expect(await within(card).findByText("Loyalty Minuman Gratis")).toBeInTheDocument();
    expect(within(card).queryByText(/Pilih menunya/)).not.toBeInTheDocument();
  });

  it("switches the stamp card off, then shows it off", async () => {
    api.updateLoyaltyProgram.mockResolvedValue(answer(program({ active: false })));
    const card = await openProgramPromo();

    fireEvent.click(within(card).getByRole("switch", { name: "Stamp Card" }));

    await waitFor(() => expect(api.updateLoyaltyProgram).toHaveBeenCalledWith({ active: false }));
    expect(await screen.findByText("Stamp Card dimatikan.")).toBeInTheDocument();
    expect(within(card).getByRole("switch", { name: "Stamp Card" })).toHaveAttribute("aria-checked", "false");
    expect(within(card).getByText("Nonaktif: kasir tidak memberi stamp maupun hadiah.")).toBeInTheDocument();
  });

  it("has no Riwayat any more: members, stamps and rewards are under Dashboard → Member Stamp Card", async () => {
    const card = await openProgramPromo();

    expect(within(card).queryByRole("button", { name: "Riwayat" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("has no form to add a reward when loyalty does not say this is the HQ outlet", async () => {
    const card = await openProgramPromo();

    expect(within(card).queryByRole("button", { name: /Tambah hadiah/ })).not.toBeInTheDocument();
    expect(within(card).queryByLabelText("Nama hadiah")).not.toBeInTheDocument();
  });

  it("shows the card only on Preview kartu: a spot per stamp, each reward on its stamp, and when rule changes apply", async () => {
    const card = await openProgramPromo();
    expect(screen.queryByRole("figure", { name: "Contoh kartu" })).not.toBeInTheDocument();

    fireEvent.click(within(card).getByRole("button", { name: "Preview kartu" }));
    const dialog = screen.getByRole("dialog", { name: "Preview kartu" });
    const slots = within(within(dialog).getByRole("figure", { name: "Contoh kartu" })).getAllByRole("listitem");
    expect(slots).toHaveLength(10);
    expect(slots[0]).toHaveAttribute("aria-label", "Stamp 1");
    expect(slots[4]).toHaveAttribute("aria-label", "Stamp 5 · Minuman");
    expect(slots[9]).toHaveAttribute("aria-label", "Stamp 10 · Makanan");
    expect(within(dialog).getByText("Perubahan aturan dan posisi hadiah hanya berlaku untuk kartu baru.")).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Tutup" }));
    expect(screen.queryByRole("dialog", { name: "Preview kartu" })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Preview kartu" }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Preview kartu" })).not.toBeInTheDocument();
  });

  // The loyalty app keeps one stamp card for every outlet; the HQ outlet
  // (can_manage) changes its rules and rewards.
  describe("rules and rewards, from the HQ outlet", () => {
    const RULES = { stamps_per_card: 10, min_order_total: 25000, max_stamps_per_day: 1, card_valid_months: 3 };
    const REWARDS = [
      { id: 1, stamps: 5, label: "Minuman gratis", short: "Minuman", kind: "drink", active: true, promo_menu_item_id: null, deletable: true },
      { id: 2, stamps: 10, label: "Makanan gratis", short: "Makanan", kind: "other", active: true, promo_menu_item_id: 60, deletable: false },
    ];
    const hq = (overrides = {}) =>
      program({
        can_manage: true,
        rules: RULES,
        limits: {
          stamps_per_card: { min: 2, max: 20 },
          min_order_total: { min: 0, max: 100000000 },
          max_stamps_per_day: { min: 0, max: 10 },
          card_valid_months: { min: 1, max: 24 },
        },
        reward_kinds: [
          { value: "bun", label: "Roti" },
          { value: "drink", label: "Minuman" },
          { value: "other", label: "Lainnya" },
        ],
        rewards: REWARDS,
        ...overrides,
      });

    beforeEach(() => {
      api.getLoyaltyProgram.mockResolvedValue(answer(hq()));
      api.addLoyaltyReward.mockReset();
      api.deleteLoyaltyReward.mockReset();
    });

    it("says every rule under its name, and changes them with Ubah aturan, sending only what changed", async () => {
      api.updateLoyaltyProgram.mockResolvedValue(answer(hq({ rules: { ...RULES, stamps_per_card: 12, max_stamps_per_day: 0 } })));
      const card = await openProgramPromo();

      expect(
        within(card).getByText(
          "1 stamp per nota ≥ Rp 25.000 di luar bundling · maks 1 stamp/hari · 10 stamp per kartu · kartu berlaku 3 bulan",
          { normalizer: (text) => text.replace(/\s/g, " ") }
        )
      ).toBeInTheDocument();
      expect(within(card).queryByRole("form", { name: "Aturan Stamp Card" })).not.toBeInTheDocument();

      fireEvent.click(within(card).getByRole("button", { name: "Ubah aturan" }));
      const rules = within(card).getByRole("form", { name: "Aturan Stamp Card" });
      const save = within(rules).getByRole("button", { name: "Simpan aturan" });
      expect(within(rules).getByLabelText("Stamp per kartu")).toHaveValue(10);
      expect(within(rules).getByLabelText("Minimal belanja (Rp)")).toHaveValue(25000);
      expect(within(rules).getByLabelText("Masa berlaku kartu (bulan)")).toHaveValue(3);
      // Nothing changed yet.
      expect(save).toBeDisabled();

      fireEvent.change(within(rules).getByLabelText("Stamp per kartu"), { target: { value: "12" } });
      fireEvent.change(within(rules).getByLabelText("Maks stamp per hari (0 = tanpa batas)"), { target: { value: "0" } });
      fireEvent.click(save);

      await waitFor(() => expect(api.updateLoyaltyProgram).toHaveBeenCalledWith({ stamps_per_card: 12, max_stamps_per_day: 0 }));
      expect(await screen.findByText("Aturan Stamp Card disimpan.")).toBeInTheDocument();
      // Closed again, the card follows.
      expect(within(card).queryByRole("form", { name: "Aturan Stamp Card" })).not.toBeInTheDocument();
      expect(within(card).getByText(/12 stamp per kartu · kartu berlaku 3 bulan/)).toBeInTheDocument();
      fireEvent.click(within(card).getByRole("button", { name: "Preview kartu" }));
      expect(within(screen.getByRole("figure", { name: "Contoh kartu" })).getAllByRole("listitem")).toHaveLength(12);
    });

    it("says what loyalty refused under its field, and Batal closes the rules unchanged", async () => {
      const tooFew = "Makanan gratis ada di stamp ke-10. Pindahkan atau hapus hadiah itu dulu.";
      api.updateLoyaltyProgram.mockRejectedValue({
        response: { status: 422, data: { message: tooFew, details: { errors: { stamps_per_card: [tooFew] } } } },
      });
      const card = await openProgramPromo();

      fireEvent.click(within(card).getByRole("button", { name: "Ubah aturan" }));
      const rules = within(card).getByRole("form", { name: "Aturan Stamp Card" });
      fireEvent.change(within(rules).getByLabelText("Stamp per kartu"), { target: { value: "8" } });
      fireEvent.click(within(rules).getByRole("button", { name: "Simpan aturan" }));

      // The snackbar and under Stamp per kartu.
      await waitFor(() => expect(screen.getAllByText(tooFew)).toHaveLength(2));
      expect(within(rules).getByText(tooFew)).toBeInTheDocument();

      fireEvent.click(within(rules).getByRole("button", { name: "Batal" }));
      expect(within(card).queryByRole("form", { name: "Aturan Stamp Card" })).not.toBeInTheDocument();
      expect(within(card).getByText(/10 stamp per kartu/)).toBeInTheDocument();
    });

    it("says the HQ-only refusal as loyalty words it", async () => {
      api.addLoyaltyReward.mockRejectedValue({
        response: {
          status: 403,
          data: { message: "Hanya outlet pusat yang bisa mengubah aturan Stamp Card.", details: { reason: "not_hq" } },
        },
      });
      // Room on the card: no reward on its last stamp.
      api.getLoyaltyProgram.mockResolvedValue(answer(hq({ rewards: [REWARDS[0]] })));
      const card = await openProgramPromo();

      fireEvent.click(within(card).getByRole("button", { name: "Tambah hadiah" }));
      const form = within(card).getByRole("form", { name: "Tambah hadiah" });
      fireEvent.change(within(form).getByLabelText("Stamp ke-"), { target: { value: "3" } });
      fireEvent.change(within(form).getByLabelText("Nama hadiah"), { target: { value: "Roti" } });
      fireEvent.click(within(form).getByRole("button", { name: "Simpan" }));

      expect(await screen.findByText("Hanya outlet pusat yang bisa mengubah aturan Stamp Card.")).toBeInTheDocument();
    });

    it("adds a reward on a stamp, its name and picture on the card from its name", async () => {
      const added = { id: 3, stamps: 7, label: "Roti Kukus gratis", short: "Roti Kukus", kind: "bun", active: true, promo_menu_item_id: null, deletable: true };
      api.getLoyaltyProgram.mockResolvedValue(answer(hq({ rewards: [REWARDS[0]] })));
      api.addLoyaltyReward.mockResolvedValue(answer(hq({ rewards: [REWARDS[0], added] })));
      const card = await openProgramPromo();

      fireEvent.click(within(card).getByRole("button", { name: "Tambah hadiah" }));
      const form = within(card).getByRole("form", { name: "Tambah hadiah" });
      // Stamp ke- and Nama hadiah only.
      expect(within(form).queryByLabelText(/Nama singkat/)).not.toBeInTheDocument();
      expect(within(form).queryByLabelText("Gambar")).not.toBeInTheDocument();
      fireEvent.change(within(form).getByLabelText("Stamp ke-"), { target: { value: "7" } });
      fireEvent.change(within(form).getByLabelText("Nama hadiah"), { target: { value: " Roti Kukus gratis " } });
      fireEvent.click(within(form).getByRole("button", { name: "Simpan" }));

      await waitFor(() =>
        expect(api.addLoyaltyReward).toHaveBeenCalledWith({ stamps: 7, label: "Roti Kukus gratis", short: "Roti Kukus", kind: "bun" })
      );
      expect(await screen.findByText("Hadiah ditambahkan.")).toBeInTheDocument();
      expect(within(card).queryByRole("form", { name: "Tambah hadiah" })).not.toBeInTheDocument();
      expect(within(card).getByRole("listitem", { name: "Stamp ke-7 · Roti Kukus gratis" })).toBeInTheDocument();
      // On its stamp in Preview kartu.
      fireEvent.click(within(card).getByRole("button", { name: "Preview kartu" }));
      expect(within(screen.getByRole("figure", { name: "Contoh kartu" })).getByRole("listitem", { name: "Stamp 7 · Roti Kukus" })).toBeInTheDocument();
    });

    it("adds no reward once the card's last stamp has one: the card is full", async () => {
      const card = await openProgramPromo();

      expect(within(card).getByRole("button", { name: "Tambah hadiah" })).toBeDisabled();
      expect(within(card).getByText("Kartu penuh: stamp ke-10 sudah ada hadiahnya.")).toBeInTheDocument();
      fireEvent.click(within(card).getByRole("button", { name: "Tambah hadiah" }));
      expect(within(card).queryByRole("form", { name: "Tambah hadiah" })).not.toBeInTheDocument();
    });

    it("moves a reward to another stamp, sending only what changed", async () => {
      api.updateLoyaltyReward.mockResolvedValue(answer(hq({ rewards: [{ ...REWARDS[0], stamps: 6 }, REWARDS[1]] })));
      const card = await openProgramPromo();

      const button = within(card).getByRole("button", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" });
      expect(button).toHaveTextContent("Ubah stamp");
      fireEvent.click(button);
      const form = within(card).getByRole("form", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" });
      expect(within(form).getByLabelText("Stamp ke-")).toHaveValue(5);
      expect(within(form).getByLabelText("Nama hadiah")).toHaveValue("Minuman gratis");
      fireEvent.change(within(form).getByLabelText("Stamp ke-"), { target: { value: "6" } });
      fireEvent.click(within(form).getByRole("button", { name: "Simpan" }));

      await waitFor(() => expect(api.updateLoyaltyReward).toHaveBeenCalledWith({ id: 1, stamps: 6 }));
      expect(await screen.findByText("Hadiah disimpan.")).toBeInTheDocument();
      expect(within(card).getByRole("listitem", { name: "Stamp ke-6 · Minuman gratis" })).toBeInTheDocument();
    });

    it("renames a reward, its name and picture on the card too", async () => {
      api.updateLoyaltyReward.mockResolvedValue(answer(hq()));
      const card = await openProgramPromo();

      fireEvent.click(within(card).getByRole("button", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" }));
      const form = within(card).getByRole("form", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" });
      fireEvent.change(within(form).getByLabelText("Nama hadiah"), { target: { value: "Kopi Susu gratis " } });
      fireEvent.click(within(form).getByRole("button", { name: "Simpan" }));

      await waitFor(() =>
        expect(api.updateLoyaltyReward).toHaveBeenCalledWith({ id: 1, label: "Kopi Susu gratis", short: "Kopi Susu" })
      );
      // Still a drink: the same picture, not sent. A bread now: its picture.
      fireEvent.click(within(card).getByRole("button", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" }));
      const again = within(card).getByRole("form", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" });
      fireEvent.change(within(again).getByLabelText("Nama hadiah"), { target: { value: "Roti Bakar gratis" } });
      fireEvent.click(within(again).getByRole("button", { name: "Simpan" }));

      await waitFor(() =>
        expect(api.updateLoyaltyReward).toHaveBeenLastCalledWith({ id: 1, label: "Roti Bakar gratis", short: "Roti Bakar", kind: "bun" })
      );
    });

    it("switches a reward off from its row once confirmed, into Hadiah nonaktif, and back on", async () => {
      const off = { ...REWARDS[0], active: false };
      api.updateLoyaltyReward
        .mockResolvedValueOnce(answer(hq({ rewards: [off, REWARDS[1]] })))
        .mockResolvedValueOnce(answer(hq()));
      const card = await openProgramPromo();
      expect(within(card).queryByRole("button", { name: /Hadiah nonaktif/ })).not.toBeInTheDocument();

      // Beside Ubah stamp, not in its form.
      fireEvent.click(within(card).getByRole("button", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" }));
      const form = within(card).getByRole("form", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" });
      expect(within(form).queryByRole("switch")).not.toBeInTheDocument();
      expect(within(form).queryByRole("button", { name: /Nonaktifkan/ })).not.toBeInTheDocument();
      fireEvent.click(within(form).getByRole("button", { name: "Batal" }));
      const button = within(card).getByRole("button", { name: "Nonaktifkan Stamp ke-5 · Minuman gratis" });
      expect(button).toHaveTextContent("Nonaktifkan");
      // Asked first: Batal leaves it on.
      fireEvent.click(button);
      let dialog = screen.getByRole("dialog", { name: "Nonaktifkan hadiah?" });
      expect(dialog).toHaveTextContent("Stamp ke-5 · Minuman gratis tidak diberikan lagi ke member");
      fireEvent.click(within(dialog).getByRole("button", { name: "Batal" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(api.updateLoyaltyReward).not.toHaveBeenCalled();
      fireEvent.click(button);
      dialog = screen.getByRole("dialog", { name: "Nonaktifkan hadiah?" });
      fireEvent.click(within(dialog).getByRole("button", { name: "Nonaktifkan" }));

      await waitFor(() => expect(api.updateLoyaltyReward).toHaveBeenCalledWith({ id: 1, active: false }));
      expect(await screen.findByText("Hadiah dinonaktifkan.")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      // Out of Hadiah, kept apart (closed until opened).
      const rows = within(within(card).getByRole("list", { name: "Hadiah" })).getAllByRole("listitem");
      expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual(["Stamp ke-10 · Makanan gratis"]);
      expect(within(card).queryByRole("list", { name: "Hadiah nonaktif" })).not.toBeInTheDocument();
      fireEvent.click(within(card).getByRole("button", { name: "Hadiah nonaktif (1) ▾" }));
      const inactive = within(card).getByRole("listitem", { name: "Minuman gratis" });
      expect(inactive).toHaveTextContent("stamp ke-5");

      // Still on its stamp: back at once.
      fireEvent.click(within(inactive).getByRole("button", { name: "Aktifkan Minuman gratis" }));
      await waitFor(() => expect(api.updateLoyaltyReward).toHaveBeenLastCalledWith({ id: 1, active: true }));
      expect(await screen.findByText("Hadiah diaktifkan lagi.")).toBeInTheDocument();
      expect(within(card).getByRole("listitem", { name: "Stamp ke-5 · Minuman gratis" })).toBeInTheDocument();
    });

    it("frees the card for a new reward: a switched-off one on the last stamp doesn't fill it", async () => {
      api.getLoyaltyProgram.mockResolvedValue(answer(hq({ rewards: [REWARDS[0], { ...REWARDS[1], active: false }] })));
      const card = await openProgramPromo();

      expect(within(card).getByRole("button", { name: "Tambah hadiah" })).toBeEnabled();
      expect(within(card).queryByText(/Kartu penuh/)).not.toBeInTheDocument();
    });

    it("puts a reward whose stamp another took back on a free stamp, saying what loyalty refused", async () => {
      const full = "Kartu sudah penuh: stamp ke-10 sudah ada hadiahnya.";
      // Makanan gratis was claimed, switched off, and its stamp went to Kopi gratis.
      const moved = { ...REWARDS[1], stamps: null, active: false };
      const kopi = { id: 3, stamps: 10, label: "Kopi gratis", short: "Kopi", kind: "drink", active: true, promo_menu_item_id: null, deletable: true };
      api.getLoyaltyProgram.mockResolvedValue(answer(hq({ rewards: [REWARDS[0], kopi, moved] })));
      api.updateLoyaltyReward.mockRejectedValueOnce({
        response: { status: 422, data: { message: full, details: { errors: { stamps: [full] } } } },
      });
      const card = await openProgramPromo();

      fireEvent.click(within(card).getByRole("button", { name: "Hadiah nonaktif (1) ▾" }));
      const row = within(card).getByRole("listitem", { name: "Makanan gratis" });
      expect(row).not.toHaveTextContent("stamp ke-");
      // Claimed: kept, no Hapus.
      expect(within(row).queryByRole("button", { name: "Hapus Makanan gratis" })).not.toBeInTheDocument();
      fireEvent.click(within(row).getByRole("button", { name: "Aktifkan Makanan gratis" }));
      expect(api.updateLoyaltyReward).not.toHaveBeenCalled();

      const form = within(row).getByRole("form", { name: "Aktifkan Makanan gratis" });
      fireEvent.change(within(form).getByLabelText("Stamp ke-"), { target: { value: "3" } });
      fireEvent.click(within(form).getByRole("button", { name: "Aktifkan" }));

      await waitFor(() => expect(api.updateLoyaltyReward).toHaveBeenCalledWith({ id: 2, active: true, stamps: 3 }));
      expect(await within(form).findByText(full)).toBeInTheDocument();
    });

    it("deletes only a reward never handed over, once confirmed", async () => {
      api.deleteLoyaltyReward.mockResolvedValue(answer(hq({ rewards: [REWARDS[1]] })));
      const card = await openProgramPromo();

      // Stamp 10 was handed over already: kept.
      fireEvent.click(within(card).getByRole("button", { name: "Ubah stamp Stamp ke-10 · Makanan gratis" }));
      let form = within(card).getByRole("form", { name: "Ubah stamp Stamp ke-10 · Makanan gratis" });
      expect(within(form).queryByRole("button", { name: "Hapus hadiah" })).not.toBeInTheDocument();
      expect(within(form).getByText("Sudah diklaim member, jadi tidak bisa dihapus.")).toBeInTheDocument();
      fireEvent.click(within(form).getByRole("button", { name: "Batal" }));

      fireEvent.click(within(card).getByRole("button", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" }));
      form = within(card).getByRole("form", { name: "Ubah stamp Stamp ke-5 · Minuman gratis" });
      expect(within(form).queryByText(/tidak bisa dihapus/)).not.toBeInTheDocument();
      fireEvent.click(within(form).getByRole("button", { name: "Hapus hadiah" }));
      expect(api.deleteLoyaltyReward).not.toHaveBeenCalled();
      fireEvent.click(within(form).getByRole("button", { name: "Hapus" }));

      await waitFor(() => expect(api.deleteLoyaltyReward).toHaveBeenCalledWith(1));
      expect(await screen.findByText("Hadiah dihapus.")).toBeInTheDocument();
      expect(within(card).queryByRole("listitem", { name: "Stamp ke-5 · Minuman gratis" })).not.toBeInTheDocument();
    });

    it("shows another outlet the rewards locked, each reward's menu still its own to pick", async () => {
      api.getLoyaltyProgram.mockResolvedValue(
        answer(hq({ can_manage: false, outlet: { code: "VOKASI", name: "Outlet Vokasi", is_hq: false } }))
      );
      const onEditMenu = vi.fn();
      renderWithProviders(<PromoProgramSettings onEditMenu={onEditMenu} />, { preloadedState: asAdmin });
      const card = await screen.findByRole("region", { name: "Stamp Card" });

      expect(within(card).getByText("Aturan dan hadiah diatur dari outlet pusat.")).toBeInTheDocument();
      expect(within(card).getByText("Outlet ini: Outlet Vokasi")).toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: "Ubah aturan" })).not.toBeInTheDocument();
      expect(within(card).getByText(/10 stamp per kartu · kartu berlaku 3 bulan/)).toBeInTheDocument();
      expect(within(card).getByRole("switch", { name: "Stamp Card" })).toBeDisabled();
      expect(within(card).queryByRole("button", { name: /^Ubah stamp / })).not.toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: "Tambah hadiah" })).not.toBeInTheDocument();

      fireEvent.click(within(card).getByRole("button", { name: "Ubah menu hadiah Stamp ke-10 · Makanan gratis" }));
      expect(onEditMenu).toHaveBeenCalledWith(60);
    });

    it("shows kasir the rules' summary without changing anything", async () => {
      renderWithProviders(<PromoProgramSettings readOnly />, { preloadedState: asCashier });
      const card = await screen.findByRole("region", { name: "Stamp Card" });

      expect(within(card).getByText(/maks 1 stamp\/hari · 10 stamp per kartu/)).toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: "Ubah aturan" })).not.toBeInTheDocument();
      expect(within(card).queryByRole("button", { name: "Tambah hadiah" })).not.toBeInTheDocument();
      expect(within(card).queryByText("Aturan dan hadiah diatur dari outlet pusat.")).not.toBeInTheDocument();
    });
  });

  // Dashboard → Member Stamp Card (tests/integration/dashboard.test.jsx opens it).
  describe("Member Stamp Card", () => {
    const REDEEMED = {
      id: 7,
      redeemed_at: "2026-11-20T13:05:00+07:00",
      customer: { code: "NSK-000002", name: null, phone: "621234567890" },
      reward: { stamps: 5, label: "Minuman gratis" },
      menu_name: "Loyalty Minuman (Americano)",
      outlet: { code: "PUSAT", name: "Outlet Pusat" },
      order: { id: 90, code: "NSK-90" },
      cashier: "Kasir Pagi",
    };
    const STAMPED = {
      id: 31,
      stamped_at: "2026-11-19T10:15:00+07:00",
      stamp_number: 3,
      card_number: "NSK-000002-01",
      customer: { code: "NSK-000002", name: "Budi", phone: "621234567890" },
      outlet: { code: "PUSAT", name: "Outlet Pusat" },
      order: { id: 88, code: "NSK-88" },
      cashier: "Kasir Pagi",
    };
    // Given by loyalty:give-stamps: no order, no cashier.
    const GIVEN = { ...STAMPED, id: 30, stamp_number: 2, order: null, cashier: null };
    const history = (data, meta) => answer({ data, meta: { page: 1, per_page: 20, total: data.length, last_page: 1, ...meta } });
    const openStampHistory = async () => {
      renderWithProviders(<MemberStampCard />, { preloadedState: asAdmin });
      return screen.findByRole("region", { name: "Member Stamp Card" });
    };
    const openView = async (label) => {
      const dialog = await openStampHistory();
      fireEvent.click(within(within(dialog).getByRole("group", { name: "Jenis data stamp card" })).getByRole("button", { name: label }));
      return dialog;
    };
    const openStamps = () => openView("Stamp Masuk");
    const openHistory = () => openView("Hadiah");

    beforeEach(() => {
      api.getLoyaltyMembers.mockReset();
      api.getLoyaltyMembers.mockResolvedValue(history([]));
      api.getLoyaltyStamps.mockReset();
      api.getLoyaltyStamps.mockResolvedValue(history([STAMPED, GIVEN]));
      api.getLoyaltyRedemptions.mockReset();
      api.getLoyaltyRedemptions.mockResolvedValue(history([REDEEMED]));
    });

    it("opens on Member, the first tab, before Stamp Masuk and Hadiah", async () => {
      const dialog = await openStampHistory();

      const views = within(dialog).getByRole("group", { name: "Jenis data stamp card" });
      expect(within(views).getAllByRole("button").map((button) => button.textContent)).toEqual([
        "Member",
        "Stamp Masuk",
        "Hadiah",
      ]);
      expect(within(views).getByRole("button", { name: "Member" })).toHaveAttribute("aria-pressed", "true");
      await waitFor(() => expect(api.getLoyaltyMembers).toHaveBeenCalledWith({ page: 1, perPage: 20, q: "" }));
      expect(api.getLoyaltyStamps).not.toHaveBeenCalled();
    });

    it("lists the stamps given: when, who, which stamp of which card, the nota and the cashier", async () => {
      const dialog = await openStamps();

      const views = within(dialog).getByRole("group", { name: "Jenis data stamp card" });
      expect(within(views).getByRole("button", { name: "Stamp Masuk" })).toHaveAttribute("aria-pressed", "true");
      const row = (await within(dialog).findByText("NSK-88")).closest("tr");
      expect(Array.from(row.cells).map((cell) => cell.textContent)).toEqual([
        "19/11/26 10:15",
        "01234567890NSK-000002 · Budi",
        "Stamp ke-3NSK-000002-01",
        "Outlet Pusat",
        "NSK-88",
        "Kasir Pagi",
      ]);
      const given = within(dialog).getByText("Tanpa nota").closest("tr");
      expect(given.cells[2]).toHaveTextContent("Stamp ke-2");
      expect(given.cells[5]).toHaveTextContent("-");
      expect(within(dialog).getByText("2 stamp diberikan")).toBeInTheDocument();
      expect(api.getLoyaltyStamps).toHaveBeenCalledWith({ page: 1, perPage: 20, q: "" });
      expect(api.getLoyaltyRedemptions).not.toHaveBeenCalled();
    });

    it("opens the order of a nota, only to look at: what was ordered, no Print", async () => {
      api.getOrder.mockReset();
      api.getOrder.mockResolvedValue(
        answer({
          id: 88,
          orderId: "NSK-88",
          orderType: "Offline",
          paymentMethod: "Tunai",
          note: "Nota demo",
          customerDetails: { name: "Budi", phone: "081234567890" },
          items: [
            { id: 1, name: "Aren Latte", quantity: 2, price: 50000 },
            { id: 2, name: "Promo loyalty 10 stamp", quantity: 1, price: 0, discountPercent: 100 },
          ],
          bills: { total: 50000, tax: 0, totalWithTax: 50000 },
        })
      );
      const region = await openStamps();

      const nota = await within(region).findByRole("button", { name: "NSK-88" });
      // Tanpa nota (no order) is not a link.
      expect(within(region).getByText("Tanpa nota").closest("button")).toBeNull();
      fireEvent.click(nota);

      // "Memuat nota..." first, then the order.
      expect(await screen.findByText("Aren Latte")).toBeInTheDocument();
      const details = screen.getByRole("dialog", { name: "Order Details" });
      expect(api.getOrder).toHaveBeenCalledWith(88);
      expect(details).toHaveTextContent("Order ID: NSK-88");
      expect(details).toHaveTextContent("No. HP: 081234567890");
      expect(details).toHaveTextContent("Nota demo");
      expect(details).toHaveTextContent("Diskon 100%");
      expect(details).toHaveTextContent("TotalRp 50.000");
      expect(within(details).queryByRole("button", { name: "Print" })).not.toBeInTheDocument();

      fireEvent.click(within(details).getByRole("button", { name: "Close" }));
      expect(screen.queryByRole("dialog", { name: "Order Details" })).not.toBeInTheDocument();
    });

    it("says when the order of a reward's nota is gone", async () => {
      api.getOrder.mockReset();
      api.getOrder.mockRejectedValue({ response: { status: 404, data: { message: "Order not found!" } } });
      const region = await openHistory();

      fireEvent.click(await within(region).findByRole("button", { name: "NSK-90" }));

      const details = await screen.findByRole("dialog", { name: "Order Details" });
      expect(await within(details).findByRole("alert")).toHaveTextContent("Nota tidak ditemukan.");
      expect(api.getOrder).toHaveBeenCalledWith(90);
    });

    it("names the outlet of each stamp; another outlet's nota is only its text (its order is in that POS)", async () => {
      api.getLoyaltyStamps.mockResolvedValue(
        history([STAMPED, { ...STAMPED, id: 32, outlet: { code: "VOKASI", name: "Outlet Vokasi" }, order: { id: 12, code: "2612-0001" } }])
      );
      const region = await openStamps();

      expect(await within(region).findByRole("button", { name: "NSK-88" })).toBeInTheDocument();
      const other = within(region).getByText("2612-0001");
      expect(other.closest("button")).toBeNull();
      expect(other.closest("tr").cells[3]).toHaveTextContent("Outlet Vokasi");
    });

    it("says when no stamp was given yet", async () => {
      api.getLoyaltyStamps.mockResolvedValue(history([]));
      const dialog = await openStamps();

      expect(await within(dialog).findByText("Belum ada stamp yang diberikan.")).toBeInTheDocument();
    });

    it("lists the rewards handed over: when, who, which reward and menu, the nota and the cashier", async () => {
      const dialog = await openHistory();

      const row = (await within(dialog).findByText("NSK-90")).closest("tr");
      expect(Array.from(row.cells).map((cell) => cell.textContent)).toEqual([
        "20/11/26 13:05",
        "01234567890NSK-000002",
        "Stamp ke-5 · Minuman gratis",
        "Loyalty Minuman (Americano)",
        "Outlet Pusat",
        "NSK-90",
        "Kasir Pagi",
      ]);
      expect(within(dialog).getByText("1 hadiah ditukar")).toBeInTheDocument();
      expect(api.getLoyaltyRedemptions).toHaveBeenCalledWith({ page: 1, perPage: 20, q: "" });

    });

    it("searches by phone and pages through", async () => {
      api.getLoyaltyRedemptions.mockResolvedValue(history([REDEEMED], { total: 25, last_page: 2 }));
      const dialog = await openHistory();
      await within(dialog).findByText("NSK-90");

      fireEvent.click(within(dialog).getByRole("button", { name: "Berikutnya" }));
      await waitFor(() => expect(api.getLoyaltyRedemptions).toHaveBeenLastCalledWith({ page: 2, perPage: 20, q: "" }));

      fireEvent.change(within(dialog).getByLabelText("Cari"), { target: { value: "0812" } });
      await waitFor(() => expect(api.getLoyaltyRedemptions).toHaveBeenLastCalledWith({ page: 1, perPage: 20, q: "0812" }));
    });

    it("says when nothing was handed over yet", async () => {
      api.getLoyaltyRedemptions.mockResolvedValue(history([]));
      const dialog = await openHistory();

      expect(await within(dialog).findByText("Belum ada hadiah yang ditukar.")).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: "Berikutnya" })).not.toBeInTheDocument();
    });

    describe("Member", () => {
      // 12 stamps over two cards (the first full), one reward handed over and
      // one ready; and a member who never got a stamp.
      const MEMBER = {
        id: 4,
        customer: { code: "NSK-000004", name: "Demo Makanan", phone: "62987654321" },
        registered_at: "2026-11-01T09:00:00+07:00",
        total_stamps: 12,
        last_stamp_at: "2026-11-19T12:00:00+07:00",
        cards: 2,
        // Numbered year-month-sequence; valid until 3 months after its first stamp.
        card: { number: "26-11-004", stamps: 2, slots: 10, status: "active", expires_at: "2027-02-19T23:59:59+07:00" },
        rewards_redeemed: 1,
        rewards_ready: 1,
      };
      const NEW_MEMBER = {
        id: 9,
        customer: { code: "NSK-000009", name: null, phone: "6281111111111" },
        registered_at: "2026-11-22T09:00:00+07:00",
        total_stamps: 0,
        last_stamp_at: null,
        cards: 1,
        // No stamp yet: no expiry yet.
        card: { number: "26-11-009", stamps: 0, slots: 10, status: "active", expires_at: null },
        rewards_redeemed: 0,
        rewards_ready: 0,
      };
      // Member is the tab the page opens on.
      const openMembers = openStampHistory;

      beforeEach(() => {
        api.getLoyaltyMembers.mockReset();
        api.getLoyaltyMembers.mockResolvedValue(history([MEMBER, NEW_MEMBER]));
      });

      it("lists every member with all the stamps they earned, their card now and their rewards", async () => {
        const dialog = await openMembers();

        const row = (await within(dialog).findByText("26-11-004")).closest("tr");
        expect(Array.from(row.cells).map((cell) => cell.textContent)).toEqual([
          "0987654321NSK-000004 · Demo Makanan",
          "122 kartu",
          "2/1026-11-004",
          "19/02/2027",
          "1 ditukar1 siap ditukar",
          "19/11/26 12:00",
          "Reset PIN",
        ]);
        const fresh = within(dialog).getByText("26-11-009").closest("tr");
        expect(fresh.cells[1]).toHaveTextContent("01 kartu");
        expect(fresh.cells[3]).toHaveTextContent(/^-$/);
        expect(fresh.cells[5]).toHaveTextContent("Belum ada");
        expect(within(dialog).getByText("2 member")).toBeInTheDocument();
        expect(api.getLoyaltyMembers).toHaveBeenCalledWith({ page: 1, perPage: 20, q: "" });
      });

      it("resets a member's PIN only after Reset PIN is confirmed", async () => {
        api.resetLoyaltyMemberPin.mockReset();
        api.resetLoyaltyMemberPin.mockResolvedValue(answer({ id: 4, own_pin: false }));
        api.getLoyaltyMembers.mockResolvedValue(history([{ ...MEMBER, own_pin: true }, { ...NEW_MEMBER, own_pin: false }]));
        const dialog = await openMembers();
        expect(within(dialog).getByRole("columnheader", { name: "Aksi" })).toBeInTheDocument();

        // Still the first PIN (last 4 digits of the number): nothing to reset.
        expect(await within(dialog).findByRole("button", { name: "Reset PIN 081111111111" })).toBeDisabled();

        const resetButton = within(dialog).getByRole("button", { name: "Reset PIN 0987654321" });
        fireEvent.click(resetButton);
        let confirm = screen.getByRole("dialog", { name: "Reset PIN member?" });
        expect(confirm).toHaveTextContent(
          "PIN 0987654321 (Demo Makanan) kembali ke 4 angka terakhir nomor HP: 4321. Pelanggan membuat PIN baru saat membuka kartu."
        );
        // Batal: nothing is reset.
        fireEvent.click(within(confirm).getByRole("button", { name: "Batal" }));
        expect(screen.queryByRole("dialog", { name: "Reset PIN member?" })).not.toBeInTheDocument();
        expect(api.resetLoyaltyMemberPin).not.toHaveBeenCalled();

        fireEvent.click(resetButton);
        confirm = screen.getByRole("dialog", { name: "Reset PIN member?" });
        fireEvent.click(within(confirm).getByRole("button", { name: "Reset PIN" }));

        expect(await screen.findByText("PIN 0987654321 direset.")).toBeInTheDocument();
        expect(api.resetLoyaltyMemberPin).toHaveBeenCalledTimes(1);
        expect(api.resetLoyaltyMemberPin).toHaveBeenCalledWith(4);
        expect(screen.queryByRole("dialog", { name: "Reset PIN member?" })).not.toBeInTheDocument();
        // The list is read again (own_pin now false).
        await waitFor(() => expect(api.getLoyaltyMembers).toHaveBeenCalledTimes(2));
      });

      it("shows no Aksi to a cashier", async () => {
        renderWithProviders(<MemberStampCard />, { preloadedState: asCashier });
        const page = await screen.findByRole("region", { name: "Member Stamp Card" });

        expect(await within(page).findByText("26-11-004")).toBeInTheDocument();
        expect(within(page).queryByRole("columnheader", { name: "Aksi" })).not.toBeInTheDocument();
        expect(within(page).queryByRole("button", { name: /^Reset PIN/ })).not.toBeInTheDocument();
      });

      it("opens the member's expired and redeemed cards from its kartu count, one line each", async () => {
        api.getLoyaltyMembers.mockResolvedValue(history([{ ...MEMBER, card_history: [
          { number: "26100003", status: "expired", stamps: 3, redemptions: [] },
          { number: "26070002", status: "redeemed", stamps: 10, redemptions: [
            { id: 7, label: "Minuman gratis", redeemed_at: REDEEMED.redeemed_at },
          ] },
        ] }, NEW_MEMBER]));
        const dialog = await openMembers();
        const summary = await within(dialog).findByText("2 kartu");
        expect(summary.tagName).toBe("SUMMARY");
        fireEvent.click(summary);

        const [expired, redeemed] = within(summary.closest("details")).getAllByRole("listitem");
        expect(expired).toHaveTextContent(/^26100003 · Kedaluwarsa · 3 stamp$/);
        expect(expired).not.toHaveAttribute("title");
        expect(redeemed).toHaveTextContent(/^26070002 · Selesai · 10 stamp · 1 hadiah$/);
        // The reward's name and date on hover.
        expect(redeemed).toHaveAttribute("title", "Minuman gratis · 20/11/2026");
        // No past cards: the count is plain text.
        expect(within(dialog).getByText("1 kartu").tagName).toBe("SPAN");
      });

      it("says a full card, its expiry still ahead (not red)", async () => {
        api.getLoyaltyMembers.mockResolvedValue(
          history([{ ...MEMBER, cards: 1, card: { ...MEMBER.card, stamps: 10, status: "completed" } }])
        );
        const dialog = await openMembers();

        expect(await within(dialog).findByText("10/10 · Penuh")).toBeInTheDocument();
        expect(within(dialog).getByText("19/02/2027")).not.toHaveClass("text-red-300");
      });

      it("says an expired card, its date in red, and searches members", async () => {
        api.getLoyaltyMembers.mockResolvedValue(
          history([{ ...MEMBER, cards: 1, card: { ...MEMBER.card, number: "26-08-001", stamps: 10, status: "expired", expires_at: "2026-11-01T23:59:59+07:00" } }])
        );
        const dialog = await openMembers();

        // Past its expiry: the date in red.
        expect(await within(dialog).findByText("10/10 · Kedaluwarsa")).toBeInTheDocument();
        expect(within(dialog).getByText("01/11/2026")).toHaveClass("text-red-300");

        fireEvent.change(within(dialog).getByLabelText("Cari"), { target: { value: "Demo" } });
        await waitFor(() => expect(api.getLoyaltyMembers).toHaveBeenLastCalledWith({ page: 1, perPage: 20, q: "Demo" }));
      });

      it("says when there is no member yet", async () => {
        api.getLoyaltyMembers.mockResolvedValue(history([]));
        const dialog = await openMembers();

        expect(await within(dialog).findByText("Belum ada member.")).toBeInTheDocument();
      });
    });
  });

  it("says when loyalty can't be reached", async () => {
    api.getLoyaltyProgram.mockRejectedValue({ response: { data: { message: "Loyalty sedang tidak tersedia." } } });
    renderWithProviders(<PromoProgramSettings />, { preloadedState: asAdmin });

    expect(await screen.findByRole("alert")).toHaveTextContent("Loyalty sedang tidak tersedia.");
  });
});
