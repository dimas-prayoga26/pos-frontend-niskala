import { useCallback, useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { MdRedeem } from "react-icons/md";
import {
  addLoyaltyReward,
  deleteLoyaltyReward,
  getLoyaltyProgram,
  getMenuItems,
  updateLoyaltyProgram,
  updateLoyaltyReward,
} from "../api";
import { formatCurrency } from "../../../shared/lib/format";
import SettingCard, { cardButtonClass, cardDangerButtonClass, cardPrimaryButtonClass } from "../../../shared/ui/SettingCard";
import Switch from "../../../shared/ui/Switch";
import minumanPicture from "../../../assets/stamp-card/minuman.svg";
import rotiKukusPicture from "../../../assets/stamp-card/roti-kukus.svg";
import sunburstPicture from "../../../assets/stamp-card/sunburst.svg";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
// The loyalty app's 422 errors field by field ({ stamps: ["..."] }), as
// pos-backend passes them on (details.errors).
const fieldErrorsOf = (error) => error?.response?.data?.details?.errors || {};

const labelClass = "text-xs font-semibold text-[#ababab]";
const inputClass =
  "mt-1 w-full rounded-md border border-[#3a3a3a] bg-[#262626] px-2.5 py-1.5 text-sm text-[#f5f5f5] outline-none focus:border-[#a79981]";

const FieldError = ({ errors, field }) =>
  errors[field]?.[0] ? <span className="mt-1 block text-xs font-normal text-red-300">{errors[field][0]}</span> : null;

// The card's rules (program.rules), each a field of Ubah aturan (its limits
// come with the program). The subtitle says them all.
const RULES = [
  { key: "stamps_per_card", label: "Stamp per kartu" },
  { key: "min_order_total", label: "Minimal belanja (Rp)" },
  { key: "max_stamps_per_day", label: "Maks stamp per hari (0 = tanpa batas)" },
  { key: "card_valid_months", label: "Masa berlaku kartu (bulan)" },
];

// The customer's printed card (system-loyalty-niskala, public/images/card):
// rust card stock, cream print, a sunburst on every spot and a reward's
// picture on its own (program.reward_kinds: bun, drink; other keeps the
// sunburst).
const CARD_STOCK = "#89402d";
const CARD_PRINT = "#ffeedc";
const KIND_PICTURES = { bun: rotiKukusPicture, drink: minumanPicture };
// A reward without a kind (an older loyalty app): from its name, as the card does.
const kindOf = (reward) => {
  if (reward.kind) return reward.kind;
  const name = `${reward.label || ""} ${reward.short || ""}`.toLowerCase();
  if (/minum|kopi|coffee|latte|drink/.test(name)) return "drink";
  if (/roti|kue|bread|bun/.test(name)) return "bun";
  return "other";
};
// More circles than any card has (limits: 20) would only break the preview.
const MAX_PREVIEW_SLOTS = 30;

// Ubah aturan (HQ outlet): the four rules, only those changed are sent.
function RulesForm({ rules, limits, mutation, onCancel }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(RULES.map(({ key }) => [key, String(rules[key] ?? "")]))
  );
  const isComplete = RULES.every(({ key }) => values[key].trim() !== "");
  const changed = RULES.filter(({ key }) => values[key].trim() !== "" && Number(values[key]) !== Number(rules[key]));
  const errors = fieldErrorsOf(mutation.error);

  const save = (event) => {
    event.preventDefault();
    mutation.mutate(Object.fromEntries(changed.map(({ key }) => [key, Number(values[key])])));
  };

  return (
    <form
      onSubmit={save}
      aria-label="Aturan Stamp Card"
      className="grid grid-cols-1 gap-3 rounded-lg border border-[#333] p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      {RULES.map(({ key, label }) => (
        <label key={key} className={labelClass}>
          {label}
          <input
            type="number"
            inputMode="numeric"
            min={limits?.[key]?.min}
            max={limits?.[key]?.max}
            value={values[key]}
            onChange={(event) => setValues((current) => ({ ...current, [key]: event.target.value }))}
            className={inputClass}
          />
          <FieldError errors={errors} field={key} />
        </label>
      ))}
      <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
        <button type="submit" disabled={!isComplete || !changed.length || mutation.isPending} className={cardPrimaryButtonClass}>
          {mutation.isPending ? "Menyimpan..." : "Simpan aturan"}
        </button>
        <button type="button" onClick={onCancel} disabled={mutation.isPending} className={cardButtonClass}>
          Batal
        </button>
        <span className="self-center text-xs text-[#8a8a8a]">Berlaku untuk kartu baru.</span>
      </div>
    </form>
  );
}

// A picture printed in the card's cream: the SVG as a mask, as on the card.
const CardPrint = ({ picture }) => (
  <span
    aria-hidden="true"
    className="absolute inset-0"
    style={{
      backgroundColor: CARD_PRINT,
      WebkitMask: `url("${picture}") center / contain no-repeat`,
      mask: `url("${picture}") center / contain no-repeat`,
    }}
  />
);

// The customer's card with these rules, as printed: rows of up to five spots
// as even as they go (10 = 5 + 5, 8 = 4 + 4), each reward's picture and short
// name on its stamp (an inactive one faded), the validity at the bottom.
function CardPreview({ slots, rewards, validMonths }) {
  const rewardAt = new Map(rewards.map((reward) => [Number(reward.stamps), reward]));
  const count = Math.min(Math.max(Number(slots) || 0, 0), MAX_PREVIEW_SLOTS);
  const columns = count ? Math.ceil(count / Math.ceil(count / 5)) : 1;

  return (
    <figure
      aria-label="Contoh kartu"
      className="w-full max-w-sm rounded-xl p-4 shadow-lg shadow-black/30"
      style={{ backgroundColor: CARD_STOCK, color: CARD_PRINT }}
    >
      <figcaption className="mb-3 flex items-baseline justify-between font-serif">
        <span className="text-sm font-bold tracking-wide">Kartu Stamp</span>
        <span className="text-xs opacity-80">{count} stamp</span>
      </figcaption>
      <ol className="grid gap-x-2 gap-y-2" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
        {Array.from({ length: count }, (_, index) => {
          const position = index + 1;
          const reward = rewardAt.get(position);
          const caption = reward ? reward.short || reward.label : "";
          const picture = reward ? KIND_PICTURES[kindOf(reward)] : null;

          return (
            <li
              key={position}
              aria-label={reward ? `Stamp ${position} · ${caption}` : `Stamp ${position}`}
              className={`flex min-w-0 flex-col items-center gap-1 ${reward?.active === false ? "opacity-40" : ""}`}
            >
              <span className="relative grid aspect-square w-full max-w-[3.25rem] place-items-center">
                <CardPrint picture={picture || sunburstPicture} />
                {!picture && (
                  <span className="relative text-xs font-bold" style={{ color: CARD_STOCK }}>
                    {reward ? <MdRedeem size={18} aria-hidden="true" /> : position}
                  </span>
                )}
              </span>
              <span className="w-full truncate text-center text-[10px] font-semibold">{caption || " "}</span>
            </li>
          );
        })}
      </ol>
      {Number(validMonths) > 0 && (
        <p className="mt-3 text-center font-serif text-[11px] opacity-80">Berlaku {validMonths} bulan sejak stamp pertama</p>
      )}
    </figure>
  );
}

// Preview kartu: the customer's card in a dialog (Tutup, Esc or the backdrop
// closes it).
function CardPreviewDialog({ slots, rewards, validMonths, onClose }) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Preview kartu"
        className="w-full max-w-sm rounded-lg bg-[#262626] p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <CardPreview slots={slots} rewards={rewards} validMonths={validMonths} />
        <p className="mt-3 text-xs text-[#8a8a8a]">Perubahan aturan dan posisi hadiah hanya berlaku untuk kartu baru.</p>
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={onClose} className={cardButtonClass}>
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}

// The name on the reward's stamp of the card, from its name: "Roti Kukus
// gratis" → "Roti Kukus" (the loyalty app keeps 30 characters).
const cardNameOf = (label) => {
  const name = label.replace(/\b(gratis|free)\b/gi, " ").replace(/\s+/g, " ").trim();
  return (name || label.trim()).slice(0, 30);
};
// Its picture on the card, from its name too (no Gambar field): one of the
// loyalty app's kinds, else none sent (the app keeps or picks "other").
const pictureKindOf = (label, kinds) => {
  const kind = kindOf({ label });
  return kinds.some((option) => option.value === kind) ? kind : null;
};

// Stamp ke- and Nama hadiah of a reward, side by side in its form (Tambah
// hadiah, Ubah stamp).
function RewardFields({ values, onChange, maxStamps, errors }) {
  const set = (field) => (event) => onChange({ ...values, [field]: event.target.value });

  return (
    <>
      <label className={`${labelClass} w-24`}>
        Stamp ke-
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={maxStamps || undefined}
          value={values.stamps}
          onChange={set("stamps")}
          className={inputClass}
        />
        <FieldError errors={errors} field="stamps" />
      </label>
      <label className={`${labelClass} min-w-[12rem] flex-1`}>
        Nama hadiah
        <input value={values.label} onChange={set("label")} placeholder="Roti Kukus gratis" className={inputClass} />
        <FieldError errors={errors} field="label" />
      </label>
    </>
  );
}

const isRewardFilled = (values) => Number.isInteger(Number(values.stamps)) && Number(values.stamps) > 0 && values.label.trim();
const rewardFormClass = "flex flex-wrap items-end gap-3 border-t border-[#333] bg-[#1c1c1c] px-4 py-3";

function AddRewardForm({ kinds, maxStamps, mutation, onCancel }) {
  const [values, setValues] = useState({ stamps: "", label: "" });

  const save = (event) => {
    event.preventDefault();
    const kind = pictureKindOf(values.label, kinds);
    mutation.mutate({
      stamps: Number(values.stamps),
      label: values.label.trim(),
      short: cardNameOf(values.label),
      ...(kind ? { kind } : {}),
    });
  };

  return (
    <form onSubmit={save} aria-label="Tambah hadiah" className={rewardFormClass}>
      <RewardFields
        values={values}
        onChange={setValues}
        maxStamps={maxStamps}
        errors={fieldErrorsOf(mutation.error)}
      />
      <span className="flex gap-2">
        <button type="submit" disabled={!isRewardFilled(values) || mutation.isPending} className={cardPrimaryButtonClass}>
          {mutation.isPending ? "Menyimpan..." : "Simpan"}
        </button>
        <button type="button" onClick={onCancel} className={cardButtonClass}>
          Batal
        </button>
      </span>
    </form>
  );
}

// A reward as the HQ outlet changes it, Aktif included: only what changed is
// sent (a new name renames its stamp on the card and may change its picture);
// Hapus only for a reward no member has claimed (deletable).
function EditRewardForm({ reward, name, kinds, maxStamps, mutation, deleteMutation, onCancel }) {
  const [values, setValues] = useState({
    stamps: String(reward.stamps ?? ""),
    label: reward.label || "",
  });
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const label = values.label.trim();
  const isRenamed = label !== (reward.label || "");
  const kind = isRenamed ? pictureKindOf(label, kinds) : null;
  const patch = {
    ...(Number(values.stamps) !== Number(reward.stamps) ? { stamps: Number(values.stamps) } : {}),
    ...(isRenamed ? { label } : {}),
    ...(isRenamed && cardNameOf(label) !== (reward.short || "") ? { short: cardNameOf(label) } : {}),
    ...(kind && kind !== (reward.kind || "") ? { kind } : {}),
  };
  const isBusy = mutation.isPending || deleteMutation.isPending;

  const save = (event) => {
    event.preventDefault();
    if (!Object.keys(patch).length) {
      onCancel();
      return;
    }
    mutation.mutate({ id: reward.id, ...patch });
  };

  return (
    <form onSubmit={save} aria-label={`Ubah stamp ${name}`} className={rewardFormClass}>
      <RewardFields
        values={values}
        onChange={setValues}
        maxStamps={maxStamps}
        errors={fieldErrorsOf(mutation.error)}
      />
      {isConfirmingDelete ? (
        <span className="flex items-center gap-2 text-sm text-[#ababab]">
          Hapus hadiah ini?
          <button
            type="button"
            onClick={() => deleteMutation.mutate(reward.id)}
            disabled={isBusy}
            className="rounded-lg bg-red-500 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-60"
          >
            Hapus
          </button>
          <button type="button" onClick={() => setIsConfirmingDelete(false)} className={cardButtonClass}>
            Batal
          </button>
        </span>
      ) : (
        <span className="flex gap-2">
          <button type="submit" disabled={!isRewardFilled(values) || isBusy} className={cardPrimaryButtonClass}>
            {mutation.isPending ? "Menyimpan..." : "Simpan"}
          </button>
          <button type="button" onClick={onCancel} className={cardButtonClass}>
            Batal
          </button>
          {reward.deletable && (
            <button type="button" onClick={() => setIsConfirmingDelete(true)} disabled={isBusy} className={cardDangerButtonClass}>
              Hapus hadiah
            </button>
          )}
        </span>
      )}
      {/* Claimed at least once: its history stays, so it is switched off instead. */}
      {reward.deletable === false && (
        <p className="basis-full text-xs text-[#8a8a8a]">Sudah diklaim member, jadi tidak bisa dihapus.</p>
      )}
    </form>
  );
}

// Nonaktifkan, asked first: the reward is not given any more and goes to
// Hadiah nonaktif (Aktifkan there puts it back). Esc, Batal or the backdrop
// closes it.
function DeactivateRewardDialog({ name, isPending, onConfirm, onClose }) {
  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === "Escape" && !isPending) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isPending, onClose]);
  const close = () => {
    if (!isPending) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="deactivate-reward-title"
        className="w-full max-w-md rounded-lg bg-[#262626] p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="deactivate-reward-title" className="text-xl font-bold text-[#f5f5f5]">
          Nonaktifkan hadiah?
        </h3>
        <p className="mt-3 text-sm leading-6 text-[#ababab]">
          <span className="font-bold text-[#f5f5f5]">{name}</span> tidak diberikan lagi ke member dan pindah ke Hadiah
          nonaktif. Bisa diaktifkan lagi nanti.
        </p>
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" onClick={close} disabled={isPending} className={cardButtonClass}>
            Batal
          </button>
          <button
            type="button"
            autoFocus
            onClick={onConfirm}
            disabled={isPending}
            className="rounded-lg bg-red-500 px-4 py-1.5 text-sm font-bold text-white transition hover:bg-red-600 disabled:opacity-60"
          >
            {isPending ? "Menonaktifkan..." : "Nonaktifkan"}
          </button>
        </div>
      </div>
    </div>
  );
}

// A row of Hadiah nonaktif: not given any more; one a member has claimed
// stays here for good (its history). Aktifkan puts it back on its stamp, or,
// when another reward took that stamp, on a free one picked here.
function InactiveRewardRow({ reward, canManage, isBusy, maxStamps, statusMutation, deleteMutation }) {
  const [stamps, setStamps] = useState(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const hasStamp = Number(reward.stamps) > 0;
  const isOwnError = statusMutation.variables?.id === reward.id;
  const errors = isOwnError ? fieldErrorsOf(statusMutation.error) : {};

  const activate = (event) => {
    event?.preventDefault();
    statusMutation.mutate({ id: reward.id, active: true, ...(stamps !== null ? { stamps: Number(stamps) } : {}) });
  };

  return (
    <li aria-label={reward.label} className="border-t border-[#333]">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
        <span className="flex flex-1 items-center gap-2 text-sm font-semibold text-[#ababab]">
          {reward.label}
          {hasStamp && <span className="text-xs font-normal text-[#777]">stamp ke-{reward.stamps}</span>}
        </span>
        {canManage &&
          stamps === null &&
          (isConfirmingDelete ? (
            <span className="flex items-center gap-2 text-sm text-[#ababab]">
              Hapus hadiah ini?
              <button
                type="button"
                onClick={() => deleteMutation.mutate(reward.id)}
                disabled={isBusy}
                className="rounded-lg bg-red-500 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-60"
              >
                Hapus
              </button>
              <button type="button" onClick={() => setIsConfirmingDelete(false)} className={cardButtonClass}>
                Batal
              </button>
            </span>
          ) : (
            <span className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  statusMutation.reset();
                  if (hasStamp) activate();
                  else setStamps("");
                }}
                disabled={isBusy}
                aria-label={`Aktifkan ${reward.label}`}
                className={cardButtonClass}
              >
                Aktifkan
              </button>
              {reward.deletable && (
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(true)}
                  disabled={isBusy}
                  aria-label={`Hapus ${reward.label}`}
                  className={cardDangerButtonClass}
                >
                  Hapus
                </button>
              )}
            </span>
          ))}
      </div>
      {/* Its stamp went to another reward: a free one, on a card not full yet. */}
      {stamps !== null && (
        <form onSubmit={activate} aria-label={`Aktifkan ${reward.label}`} className={rewardFormClass}>
          <label className={`${labelClass} w-24`}>
            Stamp ke-
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={maxStamps || undefined}
              value={stamps}
              onChange={(event) => setStamps(event.target.value)}
              className={inputClass}
            />
            <FieldError errors={errors} field="stamps" />
          </label>
          <span className="flex gap-2">
            <button type="submit" disabled={!(Number(stamps) > 0) || isBusy} className={cardPrimaryButtonClass}>
              {statusMutation.isPending ? "Menyimpan..." : "Aktifkan"}
            </button>
            <button type="button" onClick={() => setStamps(null)} className={cardButtonClass}>
              Batal
            </button>
          </span>
        </form>
      )}
    </li>
  );
}

// Menu → Promo, above the promos: the stamp card (loyalty app), its rules
// and its rewards; its members, stamps and rewards handed over are under
// Dashboard → Member Stamp Card. Off, the cashier sees no stamp card, no order
// earns a stamp and no reward is given (the stamps stay). The loyalty app
// keeps one stamp card for every outlet: its rules and rewards are changed
// from the HQ outlet only (program.can_manage); the menu each reward gives
// here is this outlet's own, set from its reward's row by any admin:
// onCreateMenu(rewardId) (Atur menu) makes it, onEditMenu(menuItemId) (Ubah
// menu) opens it. disabled: loyalty is off in Pengaturan → API; the card
// stays, greyed out, and asks nothing. readOnly (kasir): shown with its
// switches locked.
export default function PromoProgramSettings({
  onEditMenu = null,
  onCreateMenu = null,
  disabled = false,
  readOnly = false,
}) {
  const queryClient = useQueryClient();
  const [editingRewardId, setEditingRewardId] = useState(null);
  const [isAddingReward, setIsAddingReward] = useState(false);
  const [isEditingRules, setIsEditingRules] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isShowingInactive, setIsShowingInactive] = useState(false);
  // The reward whose Nonaktifkan waits for its confirmation ({ id, name }).
  const [pendingDeactivate, setPendingDeactivate] = useState(null);
  const closeDeactivateDialog = useCallback(() => setPendingDeactivate(null), []);
  const programQuery = useQuery({
    queryKey: ["loyalty-program"],
    queryFn: getLoyaltyProgram,
    enabled: !disabled,
    retry: false,
  });
  const program = programQuery.data?.data?.data;
  // For the name of the menu each reward gives.
  const { data: menuItemsRes } = useQuery({
    queryKey: ["menu-items"],
    queryFn: () => getMenuItems(),
  });
  const menuNameOf = (menuItemId) =>
    (menuItemsRes?.data?.data || []).find((menu) => Number(menu.id) === Number(menuItemId))?.name;

  // Every change answers with the whole program.
  const onSaved = (response, message) => {
    queryClient.setQueryData(["loyalty-program"], response);
    queryClient.invalidateQueries({ queryKey: ["loyalty-customer"] });
    enqueueSnackbar(message, { variant: "success" });
  };
  // Loyalty's message: a field error (422) or "only the HQ outlet" (403).
  const onFailed = (fallback) => (error) => enqueueSnackbar(errorMessage(error, fallback), { variant: "error" });
  const programMutation = useMutation({
    mutationFn: updateLoyaltyProgram,
    onSuccess: (response, { active }) => onSaved(response, active ? "Stamp Card dinyalakan." : "Stamp Card dimatikan."),
    onError: onFailed("Gagal mengubah Stamp Card."),
  });
  const rulesMutation = useMutation({
    mutationFn: updateLoyaltyProgram,
    onSuccess: (response) => {
      onSaved(response, "Aturan Stamp Card disimpan.");
      setIsEditingRules(false);
    },
    onError: onFailed("Gagal menyimpan aturan."),
  });
  const editRewardMutation = useMutation({
    mutationFn: updateLoyaltyReward,
    onSuccess: (response) => {
      onSaved(response, "Hadiah disimpan.");
      setEditingRewardId(null);
    },
    onError: onFailed("Gagal menyimpan hadiah."),
  });
  const addRewardMutation = useMutation({
    mutationFn: addLoyaltyReward,
    onSuccess: (response) => {
      onSaved(response, "Hadiah ditambahkan.");
      setIsAddingReward(false);
    },
    onError: onFailed("Gagal menambah hadiah."),
  });
  const deleteRewardMutation = useMutation({
    mutationFn: deleteLoyaltyReward,
    onSuccess: (response) => {
      onSaved(response, "Hadiah dihapus.");
      setEditingRewardId(null);
    },
    onError: onFailed("Gagal menghapus hadiah."),
  });
  // Nonaktifkan (Ubah stamp) and Aktifkan (Hadiah nonaktif).
  const rewardStatusMutation = useMutation({
    mutationFn: updateLoyaltyReward,
    onSuccess: (response, { active }) => {
      onSaved(response, active ? "Hadiah diaktifkan lagi." : "Hadiah dinonaktifkan.");
      setEditingRewardId(null);
      setPendingDeactivate(null);
    },
    onError: onFailed("Gagal mengubah hadiah."),
  });

  if (disabled) {
    return (
      <div aria-disabled="true" className="opacity-60">
        <SettingCard
          icon={<MdRedeem size={20} />}
          title="Stamp Card"
          warning="Loyalty nonaktif: aktifkan di Pengaturan → API."
          actions={<Switch checked={false} onChange={() => {}} label="Stamp Card" disabled />}
        />
      </div>
    );
  }
  if (programQuery.isPending) {
    return <p className="rounded-lg bg-[#1f1f1f] p-6 text-center text-sm text-[#ababab]">Memuat program promo...</p>;
  }
  if (programQuery.isError || !program) {
    return (
      <p role="alert" className="rounded-lg bg-[#1f1f1f] p-4 text-red-300">
        {errorMessage(programQuery.error, "Program promo gagal dimuat.")}{" "}
        <button type="button" onClick={() => programQuery.refetch()} className="underline">
          Coba lagi
        </button>
      </p>
    );
  }

  const { rules = {}, limits = {}, rewards: unsortedRewards = [], reward_kinds: rewardKinds = [] } = program;
  const rewards = [...unsortedRewards].sort((a, b) => Number(a.stamps) - Number(b.stamps));
  // Hadiah: the rewards given; Hadiah nonaktif: the switched-off ones, apart
  // (one a member has claimed can't be deleted, so it is kept there).
  const activeRewards = rewards.filter((reward) => reward.active);
  const inactiveRewards = rewards.filter((reward) => !reward.active);
  const isBusy =
    readOnly ||
    programMutation.isPending ||
    rulesMutation.isPending ||
    editRewardMutation.isPending ||
    addRewardMutation.isPending ||
    deleteRewardMutation.isPending ||
    rewardStatusMutation.isPending;
  // The HQ outlet changes the rules and the rewards; another outlet sees them
  // locked (a loyalty app without can_manage leaves the switches as before).
  const canManage = program.can_manage === true && !readOnly;
  const isLockedByHq = program.can_manage === false;
  const slots = Number(rules.stamps_per_card) || 10;
  // The card's last stamp has an active reward: the card is full, nothing
  // more is added (the loyalty app refuses it too) until one moves, is
  // switched off or the card grows. A switched-off one gives its stamp up.
  const isCardFull = activeRewards.some((reward) => Number(reward.stamps) >= slots);
  const startEditing = (rewardId) => {
    editRewardMutation.reset();
    deleteRewardMutation.reset();
    setIsAddingReward(false);
    setEditingRewardId(rewardId);
  };
  const startAdding = () => {
    addRewardMutation.reset();
    setEditingRewardId(null);
    setIsAddingReward(true);
  };

  return (
    <SettingCard
      icon={<MdRedeem size={20} />}
      title={program.name}
      subtitle={[
        `1 stamp per nota ≥ ${formatCurrency(rules.min_order_total || 0)} di luar bundling`,
        rules.max_stamps_per_day ? `maks ${rules.max_stamps_per_day} stamp/hari` : null,
        rules.stamps_per_card ? `${rules.stamps_per_card} stamp per kartu` : null,
        rules.card_valid_months ? `kartu berlaku ${rules.card_valid_months} bulan` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
      note={program.outlet?.name ? `Outlet ini: ${program.outlet.name}${program.outlet.is_hq ? " (pusat)" : ""}` : null}
      warning={program.active ? null : "Nonaktif: kasir tidak memberi stamp maupun hadiah."}
      actions={
        <>
          <button type="button" onClick={() => setIsPreviewOpen(true)} className={cardButtonClass}>
            Preview kartu
          </button>
          {canManage && !isEditingRules && (
            <button
              type="button"
              onClick={() => {
                rulesMutation.reset();
                setIsEditingRules(true);
              }}
              disabled={isBusy}
              className={cardButtonClass}
            >
              Ubah aturan
            </button>
          )}
          <Switch
            checked={Boolean(program.active)}
            onChange={(active) => programMutation.mutate({ active })}
            label={program.name}
            disabled={isBusy || isLockedByHq}
          />
        </>
      }
    >
      <div className="space-y-5">
        {isLockedByHq && <p className="text-xs text-[#ababab]">Aturan dan hadiah diatur dari outlet pusat.</p>}
        {canManage && isEditingRules && (
          <RulesForm
            rules={rules}
            limits={limits}
            mutation={rulesMutation}
            onCancel={() => setIsEditingRules(false)}
          />
        )}

        <div>
          <div className="overflow-hidden rounded-lg border border-[#333]">
            <div className="hidden items-center gap-3 bg-[#262626] px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#ababab] sm:flex">
              <span className="flex-1">Hadiah</span>
              <span className="w-64">Menu hadiah</span>
            </div>
            <ul aria-label="Hadiah">
              {activeRewards.map((reward) => {
                const name = `Stamp ke-${reward.stamps} · ${reward.label}`;
                const menuId = reward.promo_menu_item_id;
                const menuName = menuId ? menuNameOf(menuId) || `Menu #${menuId}` : "";
                const isEditing = canManage && editingRewardId === reward.id;

                return (
                  <li key={reward.id} aria-label={name} className="border-t border-[#333]">
                    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3">
                      <span className="flex flex-1 items-center gap-2">
                        <span className="text-sm font-semibold text-[#f5f5f5]">{name}</span>
                        {canManage && !isEditing && (
                          <button
                            type="button"
                            onClick={() => startEditing(reward.id)}
                            disabled={isBusy}
                            aria-label={`Ubah stamp ${name}`}
                            className="shrink-0 rounded-md bg-[#333] px-2.5 py-1 text-xs font-semibold text-[#f5f5f5] transition hover:bg-[#3d3d3d] disabled:opacity-60"
                          >
                            Ubah stamp
                          </button>
                        )}
                        {/* Off, once confirmed: to Hadiah nonaktif, not given any more. */}
                        {canManage && !isEditing && (
                          <button
                            type="button"
                            onClick={() => {
                              rewardStatusMutation.reset();
                              setPendingDeactivate({ id: reward.id, name });
                            }}
                            disabled={isBusy}
                            aria-label={`Nonaktifkan ${name}`}
                            className="shrink-0 rounded-md bg-red-500/15 px-2.5 py-1 text-xs font-semibold text-red-400 transition hover:bg-red-500/25 disabled:opacity-60"
                          >
                            Nonaktifkan
                          </button>
                        )}
                      </span>
                      {/* This outlet's menu its Tukar puts in the order: Atur menu makes it, Ubah menu changes it. */}
                      <span className="flex w-full items-center justify-between gap-2 sm:w-64">
                        <span
                          aria-label={`Menu hadiah ${name}`}
                          className={`truncate text-sm ${menuName ? "text-[#f5f5f5]" : "text-amber-300"}`}
                        >
                          {menuName || "Belum ada menu"}
                        </span>
                        {onEditMenu && menuId && (
                          <button
                            type="button"
                            onClick={() => onEditMenu(menuId)}
                            aria-label={`Ubah menu hadiah ${name}`}
                            className="shrink-0 rounded-md bg-[#333] px-2.5 py-1 text-xs font-semibold text-[#f5f5f5] transition hover:bg-[#3d3d3d]"
                          >
                            Ubah menu
                          </button>
                        )}
                        {onCreateMenu && !menuId && (
                          <button
                            type="button"
                            onClick={() => onCreateMenu(reward.id)}
                            aria-label={`Atur menu hadiah ${name}`}
                            className="shrink-0 rounded-md bg-[#a79981] px-2.5 py-1 text-xs font-bold text-[#101010] transition hover:bg-[#b7aa94]"
                          >
                            + Atur menu
                          </button>
                        )}
                      </span>
                    </div>
                    {isEditing && (
                      <EditRewardForm
                        reward={reward}
                        name={name}
                        kinds={rewardKinds}
                        maxStamps={rules.stamps_per_card}
                        mutation={editRewardMutation}
                        deleteMutation={deleteRewardMutation}
                        onCancel={() => setEditingRewardId(null)}
                      />
                    )}
                  </li>
                );
              })}
              {!activeRewards.length && (
                <li className="border-t border-[#333] px-4 py-3 text-sm text-[#777]">Belum ada hadiah aktif.</li>
              )}
            </ul>
            {canManage && isAddingReward && !isCardFull ? (
              <AddRewardForm
                kinds={rewardKinds}
                maxStamps={rules.stamps_per_card}
                mutation={addRewardMutation}
                onCancel={() => setIsAddingReward(false)}
              />
            ) : (
              (canManage || inactiveRewards.length > 0) && (
                <div className="flex flex-wrap items-center gap-3 border-t border-[#333] px-4 py-3">
                  {canManage && (
                    <>
                      <button type="button" onClick={startAdding} disabled={isBusy || isCardFull} className={cardButtonClass}>
                        Tambah hadiah
                      </button>
                      {isCardFull && <span className="text-xs text-[#ababab]">Kartu penuh: stamp ke-{slots} sudah ada hadiahnya.</span>}
                    </>
                  )}
                  {inactiveRewards.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsShowingInactive((isShowing) => !isShowing)}
                      aria-expanded={isShowingInactive}
                      className="ml-auto text-xs font-semibold text-[#ababab] transition hover:text-[#f5f5f5]"
                    >
                      Hadiah nonaktif ({inactiveRewards.length}) {isShowingInactive ? "▴" : "▾"}
                    </button>
                  )}
                </div>
              )
            )}
          </div>
          {isShowingInactive && inactiveRewards.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-lg border border-[#333]">
              <div className="bg-[#262626] px-4 py-2 text-xs font-bold uppercase tracking-wide text-[#ababab]">Hadiah nonaktif</div>
              <ul aria-label="Hadiah nonaktif">
                {inactiveRewards.map((reward) => (
                  <InactiveRewardRow
                    key={reward.id}
                    reward={reward}
                    canManage={canManage}
                    isBusy={isBusy}
                    maxStamps={rules.stamps_per_card}
                    statusMutation={rewardStatusMutation}
                    deleteMutation={deleteRewardMutation}
                  />
                ))}
              </ul>
            </div>
          )}
          {!readOnly && activeRewards.some((reward) => !reward.promo_menu_item_id) && (
            <p className="mt-2 text-xs text-amber-300">Klik Atur menu pada hadiah yang belum ada menunya.</p>
          )}
        </div>
      </div>
      {/* Outside the spaced column: a fixed layer takes no margin. */}
      {pendingDeactivate && (
        <DeactivateRewardDialog
          name={pendingDeactivate.name}
          isPending={rewardStatusMutation.isPending}
          onConfirm={() => rewardStatusMutation.mutate({ id: pendingDeactivate.id, active: false })}
          onClose={closeDeactivateDialog}
        />
      )}
      {isPreviewOpen && (
        <CardPreviewDialog
          slots={slots}
          rewards={rewards}
          validMonths={rules.card_valid_months}
          onClose={() => setIsPreviewOpen(false)}
        />
      )}
    </SettingCard>
  );
}
