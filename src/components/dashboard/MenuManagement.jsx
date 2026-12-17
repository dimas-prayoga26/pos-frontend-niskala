import OptionalTag from "../../shared/ui/OptionalTag";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import {
  addCategory,
  addMenuItem,
  addMenuServiceLines,
  deleteMenuItem,
  getCategories,
  getLoyaltyProgram,
  getMenuItems,
  getSemiItems,
  getStockItems,
  uploadMenuImage,
  updateCategory,
  setMenuItemAvailability,
  updateCategoryPositions,
  updateLoyaltyReward,
  updateMenuItem,
} from "../../https";
import { formatCurrency } from "../../utils";
import { backendBaseUrl } from "../../https/backendUrl";
import CreatableSelect2 from "../shared/CreatableSelect2";
import MultiSelect2 from "../../shared/ui/MultiSelect2";
import { bundleContentsText } from "../../features/pos/utils/bundleChoices";
import { loyaltyRewardOptionLabel } from "../../features/pos/utils/loyaltyReward";
import useLoyaltyEnabled from "../../shared/lib/useLoyaltyEnabled";
import SettingCard, { cardButtonClass, cardDangerButtonClass } from "../../shared/ui/SettingCard";
import Switch from "../../shared/ui/Switch";
import PromoSalesDialog from "./PromoSalesDialog";
import { StickerCategorySettings } from "../../features/stickers";
import ServiceScopeToggle from "./menu/ServiceScopeToggle";
import { appliesToOf, hppForService } from "./menu/serviceLists";
import ServiceIngredientBulkDialog from "./menu/ServiceIngredientBulkDialog";
import { MdErrorOutline, MdHistory, MdLocalOffer, MdRedeem } from "react-icons/md";

const iconOptions = [
  "☕",
  "🍵",
  "🥤",
  "🧋",
  "🧃",
  "🥛",
  "🍹",
  "🍾",
  "🍶",
  "🫙",
  "🫖",
  "🔥",
  "♨️",
  "🍚",
  "🍛",
  "🍜",
  "🍝",
  "🍲",
  "🥘",
  "🍱",
  "🍙",
  "🍣",
  "🍤",
  "🥟",
  "🍗",
  "🍖",
  "🥩",
  "🍔",
  "🍕",
  "🌭",
  "🥪",
  "🌮",
  "🌯",
  "🍟",
  "🍿",
  "🥨",
  "🥐",
  "🥖",
  "🍞",
  "🧇",
  "🥞",
  "🍳",
  "🥗",
  "🍰",
  "🧁",
  "🥧",
  "🍮",
  "🍩",
  "🍪",
  "🍦",
  "🍨",
  "🍧",
  "🍌",
  "🍓",
  "🥭",
  "🥡",
  "🧾",
  "🏷️",
  "🎟️",
  "➕",
];

const categoryStatusOptions = [
  { id: "active", text: "Aktif" },
  { id: "inactive", text: "Nonaktif" },
];
const menuAvailabilityOptions = [
  { id: "available", text: "Tersedia" },
  { id: "unavailable", text: "Tidak Tersedia" },
];

const emptyCategoryForm = {
  isActive: true,
  isBundle: false,
  name: "",
  icon: "☕",
  taxRate: "",
};

const emptyMenuForm = {
  categoryId: "",
  isAvailable: true,
  name: "",
  regularPrice: "",
  includeOnlinePlatform: false,
  onlinePrice: "",
  hppCost: "",
  grossProfit: "",
  ingredients: [],
  bundleItems: [],
  discountPercent: "",
  // Jenis promo: Hadiah Stamp Card (given by Tukar, never sold; stored as
  // isLoyaltyPromo) or Paket biasa. loyaltyRewardId: the reward it gives.
  isLoyaltyPromo: false,
  loyaltyRewardId: "",
  imageFile: null,
  imagePath: "",
  description: "",
};

const MENU_DESCRIPTION_MAX_LENGTH = 1000;
const ITEMS_PER_PAGE = 10;
const HIDE_AUTO_HPP_FIELD = true;

const resolveMenuImageUrl = (imagePath) => {
  if (!imagePath) return "";
  if (/^(https?:|data:|blob:)/.test(imagePath)) return imagePath;
  if (imagePath.startsWith("/uploads/")) return `${backendBaseUrl}${imagePath}`;

  return imagePath;
};

const normalizeMoneyInput = (value) => {
  const text = String(value ?? "").trim().replace(/\s/g, "");
  if (!text) return "";

  const hasComma = text.includes(",");
  const hasDot = text.includes(".");

  if (hasComma && hasDot) {
    return text.replace(/\./g, "").replace(",", ".");
  }

  if (hasComma) {
    return text.replace(",", ".");
  }

  if (hasDot) {
    const parts = text.split(".");
    const lastPart = parts[parts.length - 1];
    const looksLikeThousands =
      parts.length > 1 &&
      lastPart.length === 3 &&
      parts.every((part) => /^\d+$/.test(part));

    return looksLikeThousands ? text.replace(/\./g, "") : text;
  }

  return text;
};

const parseMoneyInput = (value, fallback = 0) => {
  const normalized = normalizeMoneyInput(value);
  if (!normalized) return fallback;

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const isValidMoneyInput = (value) => {
  if (value === "" || value === null || value === undefined) return true;

  const normalized = normalizeMoneyInput(value);
  return normalized !== "" && Number.isFinite(Number(normalized));
};

const getCategoryId = (category) => String(category?.id || category?._id || "");
const getMenuItemId = (item) => String(item?.id || item?._id || "");

// Kategori Promo: a menu of a promo category (isBundle) is a package of other
// menus (bundleItems), never of another package.
const isPackageMenu = (item) =>
  Boolean(item?.isBundle) ||
  (item?.bundleItems?.length || 0) > 0 ||
  (item?.bundleChoices?.length || 0) > 0;
// A package line is a menu ({ menuItemId }) or a choice ({ isChoice,
// categoryId, label, menuItemIds }: N of its menus, of any category, that the
// cashier picks when ordering). A choice is named after its category unless
// it has a label; one whose category was deleted only has its label.
const bundleLineKey = (line) => {
  if (!line.isChoice) return String(line.menuItemId);
  return line.categoryId ? `category:${line.categoryId}` : `choice:${line.choiceId}`;
};
// Persentase Keuntungan: the margin, the share of a price (reguler or
// online) left once the HPP is paid, (harga − HPP) ÷ harga, e.g. Americano
// (15.000 − 2.556) ÷ 15.000 = 83%. Below 0% the price does not cover the
// HPP. null without a price or an HPP (a package's HPP is counted per sale).
// The platform's fee is typed per order, so the online margin is before it.
// An Online order is taken away: its margin uses the HPP Take Away.
const takeAwayHppOf = (item) => Number(item?.hppCostTakeAway ?? item?.hppCost ?? item?.hpp ?? 0);
const marginOf = (item, salePrice, hppOf = (menu) => Number(menu?.hppCost ?? menu?.hpp ?? 0)) => {
  const price = Number(salePrice ?? 0);
  const hpp = isPackageMenu(item) ? 0 : hppOf(item);
  if (!(price > 0) || !(hpp > 0)) return null;
  return (price - hpp) / price;
};
const formatPercent = (ratio) =>
  `${new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 }).format(ratio * 100)}%`;
// Normal price of one portion of a line; a choice has none (the cashier
// picks the menus).
const getBundleLinePrice = (line, menuItemsById) => {
  if (line.isChoice) return 0;

  const item = menuItemsById.get(String(line.menuItemId));
  return Number(item?.regularPrice ?? item?.price ?? 0);
};
// A promo is filled with boxes (+ Tambah Pilihan): the cashier picks one
// menu of each box (Testing: Americano or Elberry Americano; Morning Ritual:
// a coffee and a roti); a box of one menu always goes in.
// The name of a box whose menus sit in several categories: the cashier's
// select reads "Pilih Menu".
const DEFAULT_CHOICE_LABEL = "Menu";
const menuCategoryIdOf = (item) => String(item?.categoryId ?? item?.category?.id ?? "");
// Ordinary menus a package can hold, grouped per ordinary category (its own
// first), without the excluded ids.
const buildPackageMenuOptions = (categories, menuItems, excluded, ownCategoryId = "") => {
  const ordered = [
    ...categories.filter(
      (category) => ownCategoryId && getCategoryId(category) === ownCategoryId
    ),
    ...categories.filter(
      (category) =>
        getCategoryId(category) !== ownCategoryId &&
        !category.isBundle &&
        category.isActive !== false
    ),
  ];
  return [
    { id: "", text: "Pilih menu" },
    ...ordered
      .map((category) => ({
        text: category.name,
        children: menuItems
          .filter(
            (item) =>
              !isPackageMenu(item) &&
              menuCategoryIdOf(item) === getCategoryId(category) &&
              !excluded.has(getMenuItemId(item))
          )
          .map((item) => ({
            id: getMenuItemId(item),
            text: item.isAvailable === false ? `${item.name} (tidak tersedia)` : item.name,
          })),
      }))
      .filter((group) => group.children.length),
  ];
};
const normalizeStockUnit = (unit) => String(unit || "").trim().toLowerCase();

// A recipe line uses a bahan baku (stockItemId) or a bahan olahan
// (semiItemId); the form keys both as "raw:<id>" / "semi:<id>" and picks the
// kind first.
const INGREDIENT_KINDS = [
  { key: "raw", label: "Bahan Baku" },
  { key: "semi", label: "Bahan Olahan" },
];
const kindOfKey = (key) => (String(key || "").startsWith("semi:") ? "semi" : "raw");

const getIngredientKey = (ingredient) => {
  if (ingredient?.semiItemId) return `semi:${ingredient.semiItemId}`;
  if (ingredient?.stockItemId) return `raw:${ingredient.stockItemId}`;
  return "";
};

const fromIngredientKey = (key) => {
  const [kind, id] = String(key || "").split(":");
  const itemId = Number(id) || null;

  return kind === "semi"
    ? { stockItemId: null, semiItemId: itemId }
    : { stockItemId: itemId, semiItemId: null };
};

const getCogsDisplay = (stockItem) => {
  if (!stockItem) return "COGS: -";

  const unit = normalizeStockUnit(stockItem.unit);
  const averageCost = Number(stockItem.averageCost || 0);

  if (["gr", "g", "gram"].includes(unit)) {
    return `COGS: ${formatCurrency(averageCost)} / gr`;
  }

  if (["ml", "milliliter", "mililiter"].includes(unit)) {
    return `COGS: ${formatCurrency(averageCost)} / ml`;
  }

  return `COGS: ${formatCurrency(averageCost)} / ${stockItem.unit || "unit"}`;
};

// Quantities are in the item's own unit: a bahan olahan (Nasi) in portions.
const roundRecipeQuantity = (value) => Math.round((Number(value) || 0) * 10000) / 10000;

const getIngredientCost = (ingredient, stockItem) => {
  if (!stockItem) return 0;

  const quantity = Number(ingredient.quantity || 0);
  const averageCost = Number(stockItem.averageCost || 0);

  if (!Number.isFinite(quantity) || !Number.isFinite(averageCost)) return 0;

  return quantity * averageCost;
};

const getIngredientCostDescription = (ingredient, stockItem, cost) => {
  if (!stockItem) return "Pilih bahan stok dulu untuk menghitung cost.";

  const quantity = Number(ingredient.quantity || 0);
  const averageCost = Number(stockItem.averageCost || 0);

  return `${formatMoneyDisplay(averageCost)} x ${quantity || 0} ${stockItem.unit || ""} = ${formatMoneyDisplay(cost)}`;
};

const roundMoney = (value) =>
  Math.round((Number(value) || 0) * 100) / 100;

const formatMoneyDisplay = (value) =>
  Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 });

// onCreateIngredient(kind, name): a recipe bahan the search did not find,
// made at Stok Bahan ("raw" Tambah Bahan, "semi" Tambah Bahan Olahan).
// renderPromoHeader({ onEditMenu }): shown above the promos (the stamp card,
// on develop); onEditMenu(menuItemId) opens a promo it shows.
// canManage false (kasir): the same Menu Items, Promo and Categories, adding
// menus, promos and categories; Ubah, Hapus, a promo's on/off switch and
// dragging the categories stay with admins. A category has no Hapus here.
const MenuManagement = ({ onCreateIngredient, renderPromoHeader = null, canManage = true }) => {
  const queryClient = useQueryClient();
  const [activeSection, setActiveSection] = useState("menus");
  const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);
  const [menuForm, setMenuForm] = useState(emptyMenuForm);
  const newChoiceCount = useRef(0);
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingMenuItem, setEditingMenuItem] = useState(null);
  // Opened from a reward's row of the stamp card (Ubah menu): that reward is
  // its own, nothing to pick (no Jenis promo, no Hadiah dropdown).
  const [isRewardFixed, setIsRewardFixed] = useState(false);
  const [isCategoryFormOpen, setIsCategoryFormOpen] = useState(false);
  const [isMenuFormOpen, setIsMenuFormOpen] = useState(false);
  const [menuPendingDelete, setMenuPendingDelete] = useState(null);
  // Tambah ke banyak menu (Khusus Dine In / Take Away).
  const [isServiceBulkOpen, setIsServiceBulkOpen] = useState(false);
  const [isStickerCategoriesOpen, setIsStickerCategoriesOpen] = useState(false);
  // The promo whose Riwayat (who bought it) is open.
  const [salesMenu, setSalesMenu] = useState(null);
  const closeSalesDialog = useCallback(() => setSalesMenu(null), []);
  const [categorySearch, setCategorySearch] = useState("");
  const [menuSearch, setMenuSearch] = useState("");
  const [menuCategoryFilter, setMenuCategoryFilter] = useState("");
  const [menuPage, setMenuPage] = useState(1);
  const [promoSearch, setPromoSearch] = useState("");
  // What the open form makes: a menu (Menu Items) or a promo (Promo).
  const [menuFormKind, setMenuFormKind] = useState("menu");
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
  const [draggedCategoryId, setDraggedCategoryId] = useState("");

  const { data: categoriesRes } = useQuery({
    queryKey: ["categories", "management"],
    queryFn: () => getCategories({ includeInactive: true }),
    placeholderData: keepPreviousData,
  });

  const { data: menuItemsRes } = useQuery({
    queryKey: ["menu-items", "management"],
    queryFn: () => getMenuItems({ includeUnavailable: true }),
    placeholderData: keepPreviousData,
  });

  const { data: stockItemsRes } = useQuery({
    queryKey: ["stock-items", "menu-management"],
    queryFn: getStockItems,
    placeholderData: keepPreviousData,
  });

  const { data: semiItemsRes } = useQuery({
    queryKey: ["semi-items", "menu-management"],
    queryFn: getSemiItems,
    placeholderData: keepPreviousData,
  });

  const categoriesData = categoriesRes?.data?.data;
  const categories = useMemo(() => categoriesData || [], [categoriesData]);
  // Kategori Promo: their menus are listed in Promo, every other in Menu Items.
  const promoCategoryIds = useMemo(
    () => new Set(categories.filter((category) => category.isBundle).map(getCategoryId)),
    [categories]
  );
  const isPromoMenu = useCallback(
    (item) => promoCategoryIds.has(menuCategoryIdOf(item)) || isPackageMenu(item),
    [promoCategoryIds]
  );
  const menuItemsData = menuItemsRes?.data?.data;
  const menuItems = useMemo(() => menuItemsData || [], [menuItemsData]);
  const stockItemsData = stockItemsRes?.data?.data;
  const semiItemsData = semiItemsRes?.data?.data;
  // Bahan baku, then bahan olahan (e.g. Nasi, used per portion).
  const stockItems = useMemo(
    () => [
      ...(stockItemsData || []).map((item) => ({ ...item, key: `raw:${item.id || item._id}` })),
      ...(semiItemsData || []).map((item) => ({ ...item, key: `semi:${item.id || item._id}` })),
    ],
    [stockItemsData, semiItemsData]
  );
  const findIngredientItem = (key) =>
    stockItems.find((stockItem) => stockItem.key === String(key || ""));
  const menuItemsById = useMemo(
    () => new Map(menuItems.map((item) => [getMenuItemId(item), item])),
    [menuItems]
  );
  const isBundleForm = Boolean(
    categories.find((category) => getCategoryId(category) === String(menuForm.categoryId))
      ?.isBundle
  );
  // The stamp card's rewards (Pengaturan → Stamp Card). A Hadiah Stamp Card
  // promo picks its reward here; the reward keeps the link (promo_menu_item_id).
  // No loyalty key in Pengaturan → API: no stamp card, no Hadiah Stamp Card.
  const loyaltyApi = useLoyaltyEnabled();
  const { data: loyaltyProgramRes } = useQuery({
    queryKey: ["loyalty-program"],
    queryFn: getLoyaltyProgram,
    enabled: loyaltyApi.enabled,
    retry: false,
  });
  const loyaltyRewardsData = loyaltyProgramRes?.data?.data?.rewards;
  const loyaltyRewards = useMemo(() => loyaltyRewardsData || [], [loyaltyRewardsData]);
  // Stamp Card off (or loyalty unreachable): no Jenis promo dropdown.
  const isLoyaltyProgramActive = loyaltyApi.enabled && Boolean(loyaltyProgramRes?.data?.data?.active);
  const linkedRewardsOf = (menuItemId) =>
    loyaltyRewards.filter((reward) => Number(reward.promo_menu_item_id) === Number(menuItemId));
  // Opened from its reward's row: that reward, shown as text.
  const fixedReward =
    isRewardFixed && menuForm.isLoyaltyPromo
      ? loyaltyRewards.find((reward) => String(reward.id) === String(menuForm.loyaltyRewardId)) || null
      : null;
  // A Hadiah Stamp Card menu: free, so no price, discount or gross profit to fill.
  const isRewardMenuForm = isBundleForm && Boolean(menuForm.isLoyaltyPromo);
  // Hadiah options: the rewards on the card (one switched off and moved off
  // it, stamps null, is not); a reward another menu gives says which (picking
  // it moves it here).
  const loyaltyRewardOptions = loyaltyRewards.filter((reward) => Number(reward.stamps) > 0).map((reward) => {
    const givenBy = Number(reward.promo_menu_item_id);
    const otherMenu =
      givenBy && givenBy !== Number(getMenuItemId(editingMenuItem)) ? menuItemsById.get(String(givenBy)) : null;
    return {
      id: String(reward.id),
      text: `${loyaltyRewardOptionLabel(reward.stamps, loyaltyRewards)}${otherMenu ? ` (dipakai ${otherMenu.name})` : ""}`,
    };
  });
  // A promo sells at its price less its discount percent (e.g. 100% for a
  // Google Maps review).
  const discountText = String(menuForm.discountPercent ?? "").trim().replace(",", ".");
  const promoDiscount = isBundleForm && discountText ? Number(discountText) : 0;
  // Ordinary menus of a category: what a package's choice can offer.
  const categoryMenusOf = (categoryId) =>
    menuItems.filter(
      (item) => !isPackageMenu(item) && menuCategoryIdOf(item) === String(categoryId)
    );
  const categoryNameOf = (categoryId) =>
    categories.find((category) => getCategoryId(category) === String(categoryId))?.name;
  // A new box's name: its one menu's, else the category of its menus, or
  // "Menu" when they sit in several.
  const menusNameOf = (line) => {
    const menus = offeredMenusOf(line);
    if (menus.length === 1) return menus[0].name;
    const categoryIds = [...new Set(menus.map(menuCategoryIdOf))];
    if (!categoryIds.length) return "";
    return categoryIds.length === 1
      ? categoryNameOf(categoryIds[0]) || DEFAULT_CHOICE_LABEL
      : DEFAULT_CHOICE_LABEL;
  };
  // A choice's name: its label, else its category's, else its menus'.
  const choiceNameOf = (line) =>
    String(line.label || "").trim() ||
    (line.categoryId && categoryNameOf(line.categoryId)) ||
    line.name ||
    menusNameOf(line);
  // Ordinary menus a choice can still offer, grouped per category (its own
  // first): Pilihan Coffee can offer Black Coffee and White Coffee menus.
  // Every ordinary menu a box can hold, picked or not, with its HPP.
  const choiceMenuOptionsOf = (line) =>
    buildPackageMenuOptions(categories, menuItems, new Set(), String(line.categoryId || "")).map(
      (group) =>
        group.children
          ? {
              ...group,
              children: group.children.map((option) => ({
                ...option,
                text: `${option.text} · ${formatCurrency(hppOf(menuItemsById.get(option.id)))}`,
              })),
            }
          : group
    );
  const hppOf = (item) => Number(item?.hppCost ?? item?.hpp ?? 0);
  // Menus a choice line offers (its selected chips).
  const offeredMenusOf = (line) =>
    (line.menuItemIds || []).map((id) => menuItemsById.get(String(id))).filter(Boolean);
  // HPP of a promo's menus for its gross profit: a choice counts the dearest
  // menu it offers.
  const bundleHpp = menuForm.bundleItems.reduce((total, line) => {
    const quantity = Number(line.quantity) || 0;
    if (line.isChoice) {
      const hpps = offeredMenusOf(line).map(hppOf);
      return total + (hpps.length ? quantity * Math.max(...hpps) : 0);
    }

    return total + quantity * hppOf(menuItemsById.get(String(line.menuItemId)));
  }, 0);
  const isDiscountPromo = promoDiscount > 0;
  const positionCategories = useMemo(
    () => categories.filter((category) => category.isActive !== false),
    [categories]
  );
  const categorySelectOptions = useMemo(
    () =>
      categories.map((category) => ({
        id: String(category.id || category._id),
        text: `${category.icon ? `${category.icon} ` : ""}${category.name}`,
      })),
    [categories]
  );
  // A menu is made in Menu Items (a Category Menu), a promo in Promo (a
  // Kategori Promo: a package of menus already listed in the others).
  const menuFormCategoryOptions = useMemo(() => {
    const ofKind = categorySelectOptions.filter(
      (option) => promoCategoryIds.has(option.id) === (menuFormKind === "promo")
    );
    return [{ id: "", text: menuFormKind === "promo" ? "Pilih kategori promo" : "Pilih category" }, ...ofKind];
  }, [categorySelectOptions, promoCategoryIds, menuFormKind]);
  const menuCategoryFilterOptions = useMemo(
    () => [
      { id: "", text: "Semua kategori" },
      ...categorySelectOptions.filter((option) => !promoCategoryIds.has(option.id)),
    ],
    [categorySelectOptions, promoCategoryIds]
  );
  // The options of each kind.
  const ingredientKeys = menuForm.ingredients.map((ingredient) => ingredient.itemKey).join("|");
  const ingredientOptionsByKind = useMemo(() => {
    const optionsOf = (kind, emptyText) => [
      { id: "", text: emptyText },
      ...stockItems
        .filter((stockItem) => kindOfKey(stockItem.key) === kind)
        .map((stockItem) => ({ id: stockItem.key, text: stockItem.name })),
    ];
    return { raw: optionsOf("raw", "Pilih bahan baku"), semi: optionsOf("semi", "Pilih bahan olahan") };
  }, [stockItems]);
  // Pilihan of a bahan olahan line: any other bahan olahan.
  const substituteOptionsByKey = useMemo(() => {
    const semiOptions = stockItems
      .filter((stockItem) => kindOfKey(stockItem.key) === "semi")
      .map((stockItem) => ({ id: stockItem.key, text: stockItem.name }));
    return Object.fromEntries(
      ingredientKeys
        .split("|")
        .filter((key) => kindOfKey(key) === "semi")
        .map((key) => [
          key,
          [{ id: "", text: "Pilih bahan olahan" }, ...semiOptions.filter((option) => option.id !== key)],
        ])
    );
  }, [stockItems, ingredientKeys]);

  useEffect(() => {
    if (!isCategoryFormOpen && !isMenuFormOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isCategoryFormOpen, isMenuFormOpen]);

  useEffect(() => {
    if (menuForm.imageFile) {
      const nextPreviewUrl = URL.createObjectURL(menuForm.imageFile);
      setImagePreviewUrl(nextPreviewUrl);

      return () => URL.revokeObjectURL(nextPreviewUrl);
    }

    setImagePreviewUrl(resolveMenuImageUrl(menuForm.imagePath));
    return undefined;
  }, [menuForm.imageFile, menuForm.imagePath]);

  useEffect(() => {
    if (!isMenuFormOpen || !imagePreviewUrl) {
      setIsImagePreviewOpen(false);
    }
  }, [isMenuFormOpen, imagePreviewUrl]);

  const refreshMenuData = () => {
    queryClient.invalidateQueries({ queryKey: ["categories"] });
    queryClient.invalidateQueries({ queryKey: ["menu-items"] });
  };

  const categoryMutation = useMutation({
    mutationFn: (payload) =>
      editingCategory
        ? updateCategory({ categoryId: editingCategory.id || editingCategory._id, ...payload })
        : addCategory(payload),
    onSuccess: () => {
      refreshMenuData();
      enqueueSnackbar(
        editingCategory ? "Category berhasil diubah." : "Category berhasil ditambahkan.",
        { variant: "success" }
      );
      setCategoryForm(emptyCategoryForm);
      setEditingCategory(null);
      setIsCategoryFormOpen(false);
    },
    onError: (error) => {
      enqueueSnackbar(error?.response?.data?.message || "Gagal menyimpan category.", {
        variant: "error",
      });
    },
  });

  const categoryPositionMutation = useMutation({
    mutationFn: updateCategoryPositions,
    onMutate: async (categoryIds) => {
      await queryClient.cancelQueries({ queryKey: ["categories", "management"] });
      const previousCategories = queryClient.getQueryData([
        "categories",
        "management",
      ]);

      queryClient.setQueryData(["categories", "management"], (current) => {
        const currentCategories = current?.data?.data || [];
        const orderById = new Map(
          categoryIds.map((categoryId, index) => [String(categoryId), index])
        );
        const nextCategories = [...currentCategories]
          .sort(
            (firstCategory, secondCategory) =>
              (orderById.get(getCategoryId(firstCategory)) ?? 9999) -
              (orderById.get(getCategoryId(secondCategory)) ?? 9999)
          )
          .map((category, index) => ({
            ...category,
            sortOrder: (index + 1) * 10,
            position: index + 1,
          }));

        return current
          ? { ...current, data: { ...current.data, data: nextCategories } }
          : current;
      });

      return { previousCategories };
    },
    onSuccess: () => {
      refreshMenuData();
      enqueueSnackbar("Position category berhasil disimpan.", {
        variant: "success",
      });
    },
    onError: (_error, _categoryIds, context) => {
      if (context?.previousCategories) {
        queryClient.setQueryData(
          ["categories", "management"],
          context.previousCategories
        );
      }
      enqueueSnackbar("Gagal menyimpan position category.", { variant: "error" });
    },
  });

  // Hadiah Stamp Card: the reward picked gives this menu; any other reward
  // that gave it lets go (a Paket biasa gives none). Skipped while the stamp
  // card is off: the links stay as they are.
  const linkLoyaltyRewards = async (menuItemId, rewardId) => {
    if (!isLoyaltyProgramActive || !menuItemId) return false;

    const changes = loyaltyRewards
      .map((reward) => {
        const isPicked = String(reward.id) === String(rewardId);
        const givesThis = Number(reward.promo_menu_item_id) === Number(menuItemId);
        if (isPicked && !givesThis) return { id: reward.id, promoMenuItemId: Number(menuItemId) };
        if (!isPicked && givesThis) return { id: reward.id, promoMenuItemId: null };
        return null;
      })
      .filter(Boolean);
    for (const change of changes) await updateLoyaltyReward(change);

    return changes.length > 0;
  };

  const menuItemMutation = useMutation({
    mutationFn: async ({ imageFile, loyaltyRewardId, ...payload }) => {
      let imagePath = payload.imagePath;

      if (imageFile) {
        const formData = new FormData();
        formData.append("image", imageFile);
        const uploadRes = await uploadMenuImage(formData);
        imagePath = uploadRes.data?.data?.imagePath || imagePath;
      }

      const nextPayload = { ...payload, imagePath };

      const response = editingMenuItem
        ? await updateMenuItem({
            menuItemId: editingMenuItem.id || editingMenuItem._id,
            ...nextPayload,
          })
        : await addMenuItem(nextPayload);

      // The menu is saved; a reward that fails to follow is only reported.
      const menuItemId = getMenuItemId(editingMenuItem) || getMenuItemId(response?.data?.data);
      try {
        return { linkedRewards: await linkLoyaltyRewards(menuItemId, loyaltyRewardId) };
      } catch (error) {
        return { linkError: error };
      }
    },
    onSuccess: ({ linkedRewards, linkError } = {}) => {
      refreshMenuData();
      if (linkedRewards || linkError) queryClient.invalidateQueries({ queryKey: ["loyalty-program"] });
      enqueueSnackbar(
        editingMenuItem ? "Menu berhasil diubah." : "Menu berhasil ditambahkan.",
        { variant: "success" }
      );
      if (linkError) {
        enqueueSnackbar(
          `Hadiah Stamp Card gagal dihubungkan: ${linkError?.response?.data?.message || "coba simpan lagi."}`,
          { variant: "warning" }
        );
      }
      setMenuForm(emptyMenuForm);
      setEditingMenuItem(null);
      setIsMenuFormOpen(false);
    },
    onError: (error) => {
      enqueueSnackbar(error?.response?.data?.message || "Gagal menyimpan menu.", {
        variant: "error",
      });
    },
  });

  // The switch on a promo card: Tersedia on/off, nothing else saved.
  const serviceLinesMutation = useMutation({
    mutationFn: addMenuServiceLines,
    onSuccess: (response) => {
      const { added = [], skipped = [] } = response?.data?.data || {};
      enqueueSnackbar(
        `Bahan masuk ke ${added.length} menu${skipped.length ? `, ${skipped.length} sudah punya` : ""}.`,
        { variant: "success" }
      );
      setIsServiceBulkOpen(false);
      queryClient.invalidateQueries({ queryKey: ["menu-items"] });
    },
    onError: (error) =>
      enqueueSnackbar(error?.response?.data?.message || "Bahan gagal ditambahkan.", { variant: "error" }),
  });

  const availabilityMutation = useMutation({
    mutationFn: setMenuItemAvailability,
    onSuccess: (_response, { isAvailable }) => {
      refreshMenuData();
      enqueueSnackbar(isAvailable ? "Promo diaktifkan." : "Promo dinonaktifkan.", { variant: "success" });
    },
    onError: (error) => {
      enqueueSnackbar(error?.response?.data?.message || "Gagal mengubah status promo.", { variant: "error" });
    },
  });

  const menuDeleteMutation = useMutation({
    mutationFn: deleteMenuItem,
    onSuccess: () => {
      refreshMenuData();
      enqueueSnackbar("Menu berhasil dihapus.", { variant: "success" });
      setMenuPendingDelete(null);
    },
    onError: (error) => {
      enqueueSnackbar(error?.response?.data?.message || "Gagal menghapus menu.", {
        variant: "error",
      });
    },
  });

  // One list: the active categories in their POS order (dragged to move),
  // then the inactive ones.
  const orderedCategories = useMemo(
    () => [...positionCategories, ...categories.filter((category) => category.isActive === false)],
    [categories, positionCategories]
  );
  const positionOf = (category) =>
    positionCategories.findIndex((candidate) => getCategoryId(candidate) === getCategoryId(category)) + 1;
  // While searching the rows are a subset: no dragging.
  const canReorderCategories = !categorySearch.trim() && !categoryPositionMutation.isPending;
  const filteredCategories = useMemo(() => {
    const keyword = categorySearch.trim().toLowerCase();
    if (!keyword) return orderedCategories;

    return orderedCategories.filter((category) =>
      [category.name, category.icon, category.taxRate ?? category.tax ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    );
  }, [orderedCategories, categorySearch]);

  // Menu Items: the menus sold, never a promo (listed in Promo).
  const filteredMenuItems = useMemo(() => {
    const keyword = menuSearch.trim().toLowerCase();
    const selectedCategoryId = String(menuCategoryFilter || "");

    return menuItems.filter((item) =>
      !isPromoMenu(item) &&
      (!selectedCategoryId ||
        String(item.categoryId || item.category?.id || item.category?._id) ===
          selectedCategoryId) &&
      (!keyword ||
        [
          item.name,
          item.category?.name,
          item.regularPrice ?? item.price,
          item.includeOnlinePlatform ? "online" : "offline",
          item.onlinePrice,
        ]
          .join(" ")
          .toLowerCase()
          .includes(keyword))
    );
  }, [menuItems, menuSearch, menuCategoryFilter, isPromoMenu]);
  // Promo: every Kategori Promo menu (Paket biasa and Hadiah Stamp Card).
  const promoMenus = useMemo(() => {
    const keyword = promoSearch.trim().toLowerCase();
    return menuItems.filter(
      (item) =>
        isPromoMenu(item) &&
        (!keyword || [item.name, item.category?.name, bundleContentsText(item)].join(" ").toLowerCase().includes(keyword))
    );
  }, [menuItems, promoSearch, isPromoMenu]);
  // A card each, except a Hadiah Stamp Card the stamp card above already
  // shows on its (active) reward's row; one of a switched-off reward keeps its
  // card, to give it to another reward.
  const promoCards = promoMenus.filter(
    (item) =>
      !(renderPromoHeader && item.isLoyaltyPromo && linkedRewardsOf(item.id).some((reward) => reward.active))
  );

  const menuTotalPages = Math.max(
    1,
    Math.ceil(filteredMenuItems.length / ITEMS_PER_PAGE)
  );
  const paginatedMenuItems = filteredMenuItems.slice(
    (menuPage - 1) * ITEMS_PER_PAGE,
    menuPage * ITEMS_PER_PAGE
  );
  const menuStart = filteredMenuItems.length
    ? (menuPage - 1) * ITEMS_PER_PAGE + 1
    : 0;
  const menuEnd = Math.min(menuPage * ITEMS_PER_PAGE, filteredMenuItems.length);
  const costOfIngredient = useCallback(
    (ingredient) =>
      getIngredientCost(
        ingredient,
        stockItems.find((stockItem) => stockItem.key === String(ingredient.itemKey || ""))
      ),
    [stockItems]
  );
  // The stored HPP is the Dine In one (Komposisi Bahan + Khusus Dine In); the
  // Take Away one uses Khusus Take Away instead.
  const autoIngredientCostTotal = useMemo(
    () => hppForService(menuForm.ingredients, "dine_in", costOfIngredient),
    [menuForm.ingredients, costOfIngredient]
  );
  const autoTakeAwayCostTotal = useMemo(
    () => hppForService(menuForm.ingredients, "take_away", costOfIngredient),
    [menuForm.ingredients, costOfIngredient]
  );
  // A promo package has no HPP of its own (each sale counts the HPP of its
  // menus). With a discount its gross profit is the price less the discount
  // less its menus' HPP; without one it is entered by hand. A Promo loyalty
  // reward is given away: 0 (each Tukar still records the HPP of its pick).
  const autoHppCost = isBundleForm ? 0 : roundMoney(autoIngredientCostTotal);
  const autoGrossProfit = !isBundleForm
    ? roundMoney(parseMoneyInput(menuForm.regularPrice) - autoHppCost)
    : menuForm.isLoyaltyPromo
      ? 0
      : isDiscountPromo
        ? roundMoney(
            Math.round(
              (parseMoneyInput(menuForm.regularPrice) * (100 - Math.min(promoDiscount, 100))) / 100
            ) - bundleHpp
          )
        : roundMoney(parseMoneyInput(menuForm.grossProfit));
  const isGrossProfitAuto = !isBundleForm || isDiscountPromo;

  useEffect(() => {
    setMenuPage(1);
  }, [menuSearch, menuCategoryFilter]);

  useEffect(() => {
    if (menuPage > menuTotalPages) {
      setMenuPage(menuTotalPages);
    }
  }, [menuPage, menuTotalPages]);

  const updateCategoryForm = (field, value) => {
    setCategoryForm((current) => ({ ...current, [field]: value }));
  };

  // Hadiah Stamp Card is a free promo: switching to it sets Harga 0 and Diskon 100%.
  const updateLoyaltyPromo = (isLoyaltyPromo) =>
    setMenuForm((current) => ({
      ...current,
      isLoyaltyPromo,
      ...(isLoyaltyPromo ? { regularPrice: "0", discountPercent: "100" } : {}),
    }));

  const updateMenuForm = (field, value) => {
    // A new promo starts with one empty box to fill.
    const isNewPromo =
      field === "categoryId" &&
      categories.find((category) => getCategoryId(category) === String(value))?.isBundle;
    const firstBox = isNewPromo ? newChoiceLine() : null;
    setMenuForm((current) => ({
      ...current,
      [field]: value,
      ...(firstBox && !current.bundleItems.length ? { bundleItems: [firstBox] } : {}),
    }));
  };

  const updateMenuIngredient = (index, field, value) => {
    setMenuForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient, ingredientIndex) =>
        ingredientIndex === index ? { ...ingredient, [field]: value } : ingredient
      ),
    }));
  };

  const selectIngredientStockItem = (index, itemKey) => {
    const selectedStockItem = findIngredientItem(itemKey);

    setMenuForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient, ingredientIndex) =>
        ingredientIndex === index
          ? {
              ...ingredient,
              itemKey,
              ingredientName:
                selectedStockItem?.name || ingredient.ingredientName || "",
            }
          : ingredient
      ),
    }));
  };

  // Switching the kind clears an item of the other kind.
  const selectIngredientKind = (index, kind) => {
    setMenuForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient, ingredientIndex) =>
        ingredientIndex === index && ingredient.kind !== kind
          ? { ...ingredient, kind, itemKey: "", ingredientName: "", substitutes: [], appliesTo: "semua" }
          : ingredient
      ),
    }));
  };

  // What the recipe search did not find: a bahan that does not exist yet
  // (Buat → Stok Bahan, see onCreateIngredient; the menu form is left).
  const ingredientNotFound = (kind) => (term) => {
    const label = kind === "semi" ? "Bahan Olahan" : "Bahan Baku";
    return {
      message: term ? `${label} "${term}" tidak ada.` : `Belum ada ${label.toLowerCase()}.`,
      action: onCreateIngredient && `Buat ${label}`,
      onAction: onCreateIngredient && (() => onCreateIngredient(kind, term)),
    };
  };

  // A new line is used on every order (Dipakai saat: Semua).
  const addMenuIngredientField = () => {
    setMenuForm((current) => ({
      ...current,
      ingredients: [
        ...current.ingredients,
        {
          appliesTo: "semua",
          kind: "raw",
          itemKey: "",
          ingredientName: "",
          quantity: "",
          note: "",
          substitutes: [],
        },
      ],
    }));
  };

  const removeMenuIngredientField = (index) => {
    setMenuForm((current) => ({
      ...current,
      ingredients: current.ingredients.filter(
        (_, ingredientIndex) => ingredientIndex !== index
      ),
    }));
  };

  // Pilihan of a bahan olahan line ({ itemKey, extraPrice }): the kasir may
  // sell this menu with it instead (Nasi Daun Jeruk for Nasi), extraPrice more.
  const updateIngredientSubstitutes = (index, update) => {
    setMenuForm((current) => ({
      ...current,
      ingredients: current.ingredients.map((ingredient, ingredientIndex) =>
        ingredientIndex === index
          ? { ...ingredient, substitutes: update(ingredient.substitutes || []) }
          : ingredient
      ),
    }));
  };
  const addIngredientSubstitute = (index) =>
    updateIngredientSubstitutes(index, (substitutes) => [...substitutes, { itemKey: "", extraPrice: "" }]);
  const updateIngredientSubstitute = (index, substituteIndex, field, value) =>
    updateIngredientSubstitutes(index, (substitutes) =>
      substitutes.map((substitute, current) =>
        current === substituteIndex ? { ...substitute, [field]: value } : substitute
      )
    );
  const removeIngredientSubstitute = (index, substituteIndex) =>
    updateIngredientSubstitutes(index, (substitutes) =>
      substitutes.filter((_, current) => current !== substituteIndex)
    );

  // A Pilihan Menu box of its own.
  const newChoiceLine = (menuItemIds = []) => {
    newChoiceCount.current += 1;
    return {
      isChoice: true,
      choiceId: `new-${newChoiceCount.current}`,
      categoryId: "",
      label: "",
      quantity: "1",
      menuItemIds,
    };
  };

  // A new choice starts empty: its menus are picked one by one.
  const addBundleChoice = () => {
    const line = newChoiceLine();
    setMenuForm((current) => ({ ...current, bundleItems: [...current.bundleItems, line] }));
  };

  // Offers or withdraws a menu in a package's choice.
  // The menus a box offers, as picked in its multiple select.
  const setChoiceMenus = (index, menuItemIds) => {
    setMenuForm((current) => ({
      ...current,
      bundleItems: current.bundleItems.map((line, lineIndex) =>
        lineIndex === index ? { ...line, menuItemIds } : line
      ),
    }));
  };

  const setChoiceLabel = (index, label) => {
    setMenuForm((current) => ({
      ...current,
      bundleItems: current.bundleItems.map((line, lineIndex) =>
        lineIndex === index ? { ...line, label } : line
      ),
    }));
  };

  const removeBundleMenu = (index) => {
    setMenuForm((current) => ({
      ...current,
      bundleItems: current.bundleItems.filter((_, lineIndex) => lineIndex !== index),
    }));
  };

  const handleSubmitCategory = (event) => {
    event.preventDefault();

    if (!categoryForm.name.trim()) {
      enqueueSnackbar("Nama category wajib diisi.", { variant: "warning" });
      return;
    }

    const parsedTaxRate =
      categoryForm.taxRate === "" ? null : Number(categoryForm.taxRate);

    if (
      parsedTaxRate !== null &&
      (!Number.isFinite(parsedTaxRate) || parsedTaxRate < 0 || parsedTaxRate > 100)
    ) {
      enqueueSnackbar("Tax category harus di antara 0 sampai 100%.", {
        variant: "warning",
      });
      return;
    }

    categoryMutation.mutate({
      name: categoryForm.name.trim(),
      icon: categoryForm.icon.trim(),
      taxRate: parsedTaxRate,
      isActive: Boolean(categoryForm.isActive),
      isBundle: Boolean(categoryForm.isBundle),
    });
  };

  const handleSubmitMenuItem = (event) => {
    event.preventDefault();

    // Recipe rows must reference a stock item; rows without one are not saved.
    // Quantities are in the stock item's unit (Nasi: portions). A bahan
    // olahan line takes its Pilihan picked (each once, never itself).
    const substitutesOf = (semiItemId, substitutes = []) => {
      const byId = new Map();
      for (const substitute of substitutes) {
        const id = fromIngredientKey(substitute.itemKey).semiItemId;
        if (!id || id === semiItemId || byId.has(id)) continue;
        byId.set(id, { semiItemId: id, extraPrice: Math.round(parseMoneyInput(substitute.extraPrice)) });
      }
      return [...byId.values()];
    };
    const ingredients = menuForm.ingredients
      .map((ingredient) => {
        const item = fromIngredientKey(ingredient.itemKey);
        return {
          ...item,
          quantity: roundRecipeQuantity(ingredient.quantity),
          appliesTo: item.semiItemId ? "semua" : appliesToOf(ingredient),
          note: ingredient.note.trim(),
          ...(item.semiItemId && { substitutes: substitutesOf(item.semiItemId, ingredient.substitutes) }),
        };
      })
      .filter(
        (ingredient) =>
          (ingredient.stockItemId || ingredient.semiItemId) && ingredient.quantity >= 0
      );
    const substituteLines = isBundleForm
      ? []
      : menuForm.ingredients.flatMap((ingredient) =>
          kindOfKey(ingredient.itemKey) === "semi" ? ingredient.substitutes || [] : []
        );
    const basePrice = parseMoneyInput(menuForm.regularPrice);
    const onlinePrice =
      menuForm.includeOnlinePlatform && menuForm.onlinePrice !== ""
        ? parseMoneyInput(menuForm.onlinePrice)
        : null;
    const hppCost = autoHppCost;
    const grossProfit = autoGrossProfit;
    const bundleLines = isBundleForm
      ? menuForm.bundleItems.map((line, index) => ({
          ...line,
          index,
          quantity: Number(line.quantity),
        }))
      : [];
    // A Pilihan Menu box of a single menu has nothing to pick: it is a fixed
    // menu (Siang Kenyang's CLEO).
    const saveLines = bundleLines;
    const isFixedLine = (line) => !line.isChoice || (line.menuItemIds || []).length === 1;
    const bundleItems = saveLines.filter(isFixedLine).map((line) => ({
      menuItemId: Number(line.isChoice ? line.menuItemIds[0] : line.menuItemId),
      quantity: line.quantity,
    }));
    const choiceLines = saveLines.filter((line) => !isFixedLine(line));
    const bundleChoices = choiceLines.map((line) => ({
      categoryId: line.categoryId ? Number(line.categoryId) : null,
      // Left blank: named after its category; without one, it keeps its name
      // or takes its menus' category ("Menu" for several).
      label:
        String(line.label || "").trim() ||
        (line.categoryId ? null : choiceNameOf(line) || DEFAULT_CHOICE_LABEL),
      quantity: line.quantity,
      menuItemIds: (line.menuItemIds || []).map(Number),
    }));

    const hasMenuImage =
      Boolean(menuForm.imageFile) || Boolean(menuForm.imagePath.trim());

    if (
      !menuForm.categoryId ||
      !menuForm.name.trim() ||
      menuForm.regularPrice === "" ||
      !hasMenuImage
    ) {
      enqueueSnackbar(
        "Field wajib: category, nama menu, harga reguler, upload image, dan status.",
        {
          variant: "warning",
        }
      );
      return;
    }

    if (
      bundleLines.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1)
    ) {
      enqueueSnackbar("Jumlah menu paket minimal 1.", { variant: "warning" });
      return;
    }

    const emptyChoice = bundleLines.find(
      (line) => line.isChoice && !(line.menuItemIds || []).length
    );
    if (emptyChoice) {
      enqueueSnackbar(
        `Pilih minimal 1 menu untuk Pilihan ${choiceNameOf(emptyChoice) || emptyChoice.index + 1}.`,
        { variant: "warning" }
      );
      return;
    }

    // Choices of the same name would merge into one.
    const choiceNames = choiceLines.map((line) => choiceNameOf(line).toLowerCase());
    const sameName = choiceLines.find(
      (line, index) => choiceNames[index] && choiceNames.indexOf(choiceNames[index]) !== index
    );
    if (sameName) {
      enqueueSnackbar(`Nama Pilihan ${choiceNameOf(sameName)} dipakai dua kali.`, {
        variant: "warning",
      });
      return;
    }

    if (
      isBundleForm &&
      bundleLines.reduce((total, line) => total + line.quantity, 0) < 1
    ) {
      enqueueSnackbar("Paket minimal berisi 1 menu.", { variant: "warning" });
      return;
    }

    if (
      isBundleForm &&
      (!Number.isFinite(promoDiscount) || promoDiscount < 0 || promoDiscount > 100)
    ) {
      enqueueSnackbar("Diskon harus 0-100%.", { variant: "warning" });
      return;
    }

    const isLoyaltyPromo = isBundleForm && Boolean(menuForm.isLoyaltyPromo);
    if (isLoyaltyPromo && (parseMoneyInput(menuForm.regularPrice) !== 0 || promoDiscount !== 100)) {
      enqueueSnackbar("Hadiah Stamp Card harus Harga 0 dan Diskon 100%.", { variant: "warning" });
      return;
    }
    // Picked here with the promo (only while the stamp card is on).
    if (isLoyaltyPromo && isLoyaltyProgramActive && !menuForm.loyaltyRewardId) {
      enqueueSnackbar("Pilih hadiah Stamp Card-nya.", { variant: "warning" });
      return;
    }

    if (menuForm.includeOnlinePlatform && menuForm.onlinePrice === "") {
      enqueueSnackbar("Harga online wajib diisi jika platform online disertakan.", {
        variant: "warning",
      });
      return;
    }

    const baseMoneyFields = [menuForm.regularPrice];
    if (isBundleForm && !isDiscountPromo) baseMoneyFields.push(menuForm.grossProfit);

    if (menuForm.includeOnlinePlatform) {
      baseMoneyFields.push(menuForm.onlinePrice);
    }

    if (baseMoneyFields.some((value) => !isValidMoneyInput(value))) {
      enqueueSnackbar(
        "Format nominal tidak valid. Contoh yang benar: 20000, 20.000, atau 5440,5.",
        { variant: "warning" }
      );
      return;
    }

    const badSubstitute = substituteLines.find(
      (substitute) =>
        substitute.itemKey &&
        (!isValidMoneyInput(substitute.extraPrice) || parseMoneyInput(substitute.extraPrice) < 0)
    );
    if (badSubstitute) {
      enqueueSnackbar(
        `Tambahan harga ${findIngredientItem(badSubstitute.itemKey)?.name || "pilihan"} tidak valid.`,
        { variant: "warning" }
      );
      return;
    }

    if (basePrice < 0 || hppCost < 0 || (onlinePrice !== null && onlinePrice < 0)) {
      enqueueSnackbar("Harga dan HPP tidak boleh minus.", {
        variant: "warning",
      });
      return;
    }

    menuItemMutation.mutate({
      categoryId: menuForm.categoryId,
      name: menuForm.name.trim(),
      includeOnlinePlatform: Boolean(menuForm.includeOnlinePlatform),
      regularPrice: basePrice,
      onlinePrice,
      hppCost,
      grossProfit,
      ingredients: isBundleForm ? [] : ingredients,
      bundleItems,
      bundleChoices,
      discountPercent: isBundleForm ? promoDiscount : 0,
      isLoyaltyPromo,
      loyaltyRewardId: isLoyaltyPromo ? menuForm.loyaltyRewardId : "",
      imageFile: menuForm.imageFile,
      imagePath: menuForm.imagePath.trim(),
      description: menuForm.description.trim(),
      isAvailable: Boolean(menuForm.isAvailable),
    });
  };

  const startEditCategory = (category) => {
    setEditingCategory(category);
    setIsCategoryFormOpen(true);
    setCategoryForm({
      isActive: category.isActive !== false,
      isBundle: Boolean(category.isBundle),
      name: category.name,
      icon: category.icon || "☕",
      taxRate:
        category.taxRate === null || category.taxRate === undefined
          ? ""
          : String(category.taxRate),
    });
  };

  const startCreateCategory = () => {
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm);
    setIsCategoryFormOpen(true);
  };

  const startEditMenuItem = (item, { fromRewardRow = false } = {}) => {
    const fixedLines = item.bundleItems || [];
    const choices = item.bundleChoices || [];
    // A choice saved without its menus offers every menu of its category.
    const offeredIdsOf = (choice) =>
      choice.menuItemIds?.length
        ? choice.menuItemIds.map(String)
        : categoryMenusOf(choice.categoryId).map(getMenuItemId);
    // Every menu of a package in a box: a fixed menu is a box of that one
    // menu (it always goes in), a choice a box the cashier picks one of.
    const bundleItems = [
      ...fixedLines.map((line) => ({
        isChoice: true,
        choiceId: `menu-${line.menuItemId}`,
        categoryId: "",
        label: "",
        quantity: String(line.quantity ?? 1),
        menuItemIds: [String(line.menuItemId)],
      })),
      ...choices.map((choice) => ({
        isChoice: true,
        choiceId: String(choice.id),
        categoryId: choice.categoryId ? String(choice.categoryId) : "",
        label: choice.label || "",
        name: choice.categoryName,
        quantity: String(choice.quantity ?? 1),
        menuItemIds: offeredIdsOf(choice),
      })),
    ];
    setEditingMenuItem(item);
    setIsRewardFixed(fromRewardRow);
    setMenuFormKind(isPromoMenu(item) ? "promo" : "menu");
    setIsMenuFormOpen(true);
    setMenuForm({
      categoryId: String(item.categoryId || item.category?.id || ""),
      isAvailable: item.isAvailable !== false,
      name: item.name,
      regularPrice: String(item.regularPrice ?? item.price ?? ""),
      discountPercent: Number(item.discountPercent) > 0 ? String(item.discountPercent) : "",
      isLoyaltyPromo: Boolean(item.isLoyaltyPromo),
      loyaltyRewardId: item.isLoyaltyPromo
        ? String(linkedRewardsOf(getMenuItemId(item)).find((reward) => Number(reward.stamps) > 0)?.id ?? "")
        : "",
      includeOnlinePlatform: Boolean(item.includeOnlinePlatform),
      onlinePrice:
        item.onlinePrice === null || item.onlinePrice === undefined
          ? ""
          : String(item.onlinePrice),
      hppCost: String(item.hppCost ?? item.hpp ?? ""),
      grossProfit: String(item.grossProfit ?? item.profit ?? ""),
      ingredients: (item.ingredients || []).map((ingredient) => {
        const itemKey = getIngredientKey(ingredient);

        return {
          appliesTo: appliesToOf(ingredient),
          kind: kindOfKey(itemKey),
          itemKey,
          ingredientName: ingredient.ingredientName || ingredient.name || "",
          quantity: String(ingredient.quantity ?? ""),
          note: ingredient.note || "",
          substitutes: (ingredient.substitutes || []).map((substitute) => ({
            itemKey: `semi:${substitute.semiItemId}`,
            extraPrice: Number(substitute.extraPrice) > 0 ? String(substitute.extraPrice) : "",
          })),
        };
      }),
      bundleItems,
      imageFile: null,
      imagePath: item.imagePath || "",
      description: item.description || "",
    });
  };

  const startCreateMenuItem = () => {
    setEditingMenuItem(null);
    setIsRewardFixed(false);
    setMenuFormKind("menu");
    setMenuForm(emptyMenuForm);
    setIsMenuFormOpen(true);
  };

  // Ubah menu on a reward's row of the stamp card.
  const editMenuById = (menuItemId) => {
    const item = menuItemsById.get(String(menuItemId));
    if (item) startEditMenuItem(item, { fromRewardRow: true });
  };
  // + Tambah Promo: with one Kategori Promo (PROMO) it is picked, and the
  // promo starts with one empty box to fill.
  const startCreatePromo = () => {
    const onlyPromoCategory = promoCategoryIds.size === 1 ? [...promoCategoryIds][0] : "";
    setEditingMenuItem(null);
    setIsRewardFixed(false);
    setMenuFormKind("promo");
    setMenuForm({
      ...emptyMenuForm,
      categoryId: onlyPromoCategory,
      bundleItems: onlyPromoCategory ? [newChoiceLine()] : [],
    });
    setIsMenuFormOpen(true);
  };
  // Atur menu on a reward's row of the stamp card (no menu yet): a new free
  // Hadiah Stamp Card promo for that reward, which stays fixed. Tambah Promo
  // makes only Paket biasa.
  const startCreateRewardMenu = (rewardId) => {
    const onlyPromoCategory = promoCategoryIds.size === 1 ? [...promoCategoryIds][0] : "";
    setEditingMenuItem(null);
    setIsRewardFixed(true);
    setMenuFormKind("promo");
    setMenuForm({
      ...emptyMenuForm,
      categoryId: onlyPromoCategory,
      isLoyaltyPromo: true,
      loyaltyRewardId: String(rewardId),
      regularPrice: "0",
      discountPercent: "100",
      bundleItems: onlyPromoCategory ? [newChoiceLine()] : [],
    });
    setIsMenuFormOpen(true);
  };

  const resetCategoryForm = () => {
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm);
    setIsCategoryFormOpen(false);
  };

  const resetMenuForm = () => {
    setEditingMenuItem(null);
    setMenuForm(emptyMenuForm);
    setIsMenuFormOpen(false);
  };

  const handleCategoryDragStart = (category) => {
    setDraggedCategoryId(getCategoryId(category));
  };

  const handleCategoryDrop = (targetCategory) => {
    const targetCategoryId = getCategoryId(targetCategory);

    if (!draggedCategoryId || draggedCategoryId === targetCategoryId) {
      setDraggedCategoryId("");
      return;
    }

    const draggedIndex = positionCategories.findIndex(
      (category) => getCategoryId(category) === draggedCategoryId
    );
    const targetIndex = positionCategories.findIndex(
      (category) => getCategoryId(category) === targetCategoryId
    );

    if (draggedIndex < 0 || targetIndex < 0) {
      setDraggedCategoryId("");
      return;
    }

    const nextPositionCategories = [...positionCategories];
    const inactiveCategories = categories.filter(
      (category) => category.isActive === false
    );
    const [draggedCategory] = nextPositionCategories.splice(draggedIndex, 1);
    nextPositionCategories.splice(targetIndex, 0, draggedCategory);
    setDraggedCategoryId("");
    categoryPositionMutation.mutate(
      [...nextPositionCategories, ...inactiveCategories].map(getCategoryId)
    );
  };

  const confirmDeleteMenuItem = () => {
    if (!menuPendingDelete) return;

    menuDeleteMutation.mutate(menuPendingDelete.id || menuPendingDelete._id);
  };

  return (
    <div className="container mx-auto bg-[#262626] p-4 rounded-lg">
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-semibold text-[#f5f5f5]">
            Menu Management
          </h2>
          <p className="mt-1 text-sm text-[#ababab]">
            Kelola category dan item menu untuk POS.
          </p>
        </div>
        <div role="group" aria-label="Jenis data menu" className="flex rounded-lg bg-[#1f1f1f] p-1">
          {[
            ["menus", "Menu Items"],
            ["promos", "Promo"],
            ["categories", "Categories"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={activeSection === key}
              onClick={() => setActiveSection(key)}
              className={`rounded-md px-4 py-2 text-sm font-bold ${
                activeSection === key
                  ? "bg-[#a79981] text-[#101010]"
                  : "text-[#ababab]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeSection === "categories" && (
        <div className="space-y-4">
          {isCategoryFormOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/70 p-4">
              <form
                onSubmit={handleSubmitCategory}
                className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-[#1f1f1f] p-4 pb-0 shadow-2xl scrollbar-hide"
              >
                <div className="mb-4 flex flex-col gap-2 border-b border-[#333] pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-[#f5f5f5]">
                      {editingCategory ? "Ubah Category" : "Tambah Category"}
                    </h3>
                    <p className="mt-1 text-sm text-[#ababab]">
                      Isi nama, icon, tax, dan status category.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="w-fit rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5]"
                  >
                    Tutup
                  </button>
                </div>
                <label className="mt-4 block text-sm font-semibold text-[#ababab]">
                  Nama Category
                  <input
                    value={categoryForm.name}
                    onChange={(event) =>
                      updateCategoryForm("name", event.target.value)
                    }
                    placeholder="Coffee"
                    className="mt-2 w-full rounded-lg bg-[#262626] px-4 py-3 text-sm text-[#f5f5f5] outline-none"
                  />
                </label>
                <label className="mt-4 block text-sm font-semibold text-[#ababab]">
                  Icon <OptionalTag />
                  <input
                    value={categoryForm.icon}
                    onChange={(event) =>
                      updateCategoryForm("icon", event.target.value)
                    }
                    className="mt-2 w-full rounded-lg bg-[#262626] px-4 py-3 text-sm text-[#f5f5f5] outline-none"
                  />
                </label>
                <div className="mt-3 grid max-h-44 grid-cols-5 gap-2 overflow-y-auto pr-1 scrollbar-hide sm:grid-cols-8">
                  {iconOptions.map((icon) => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => updateCategoryForm("icon", icon)}
                      className={`flex h-10 items-center justify-center rounded-lg text-xl ${
                        categoryForm.icon === icon
                          ? "bg-[#a79981]"
                          : "bg-[#262626]"
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
                <label className="mt-4 block text-sm font-semibold text-[#ababab]">
                  Tax (%) <OptionalTag />
                  <input
                    value={categoryForm.taxRate}
                    onChange={(event) =>
                      updateCategoryForm("taxRate", event.target.value)
                    }
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    placeholder="Kosong = 0%"
                    className="mt-2 w-full rounded-lg bg-[#262626] px-4 py-3 text-sm text-[#f5f5f5] outline-none"
                  />
                </label>
                <label className="mt-4 flex w-fit items-center gap-3 text-sm font-semibold text-[#ababab]">
                  <span>Kategori Promo</span>
                  <input
                    type="checkbox"
                    checked={Boolean(categoryForm.isBundle)}
                    onChange={(event) =>
                      updateCategoryForm("isBundle", event.target.checked)
                    }
                    className="peer sr-only"
                  />
                  <span className="relative h-7 w-12 rounded-full bg-[#333] transition after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-[#f5f5f5] after:transition peer-checked:bg-[#a79981] peer-checked:after:translate-x-5" />
                </label>
                <label className="mt-4 block text-sm font-semibold text-[#ababab]">
                  Status
                  <div className="mt-2">
                    <CreatableSelect2
                      options={categoryStatusOptions}
                      value={categoryForm.isActive ? "active" : "inactive"}
                      onSelect={(option) =>
                        updateCategoryForm("isActive", option?.id === "active")
                      }
                      placeholder="Pilih status"
                      label="Status"
                    />
                  </div>
                </label>
                <div className="sticky bottom-0 -mx-4 mt-5 flex gap-2 border-t border-[#333] bg-[#1f1f1f] px-4 py-4">
                  <button
                    type="submit"
                    disabled={categoryMutation.isPending}
                    className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:opacity-60"
                  >
                    {categoryMutation.isPending
                      ? "Menyimpan..."
                      : editingCategory
                        ? "Simpan"
                        : "Tambah"}
                  </button>
                  <button
                    type="button"
                    onClick={resetCategoryForm}
                    className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5]"
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="rounded-lg bg-[#1f1f1f] p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#f5f5f5]">
                  Categories
                </h3>
                <p className="mt-1 text-sm text-[#ababab]">
                  {categoryPositionMutation.isPending
                    ? "Menyimpan urutan..."
                    : canManage
                      ? "Geser baris untuk mengatur urutan di POS."
                      : "Urutan category di POS."}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={startCreateCategory}
                  className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] hover:bg-[#b7aa94]"
                >
                  Tambah Category
                </button>
                {canManage && (
                  <button
                    type="button"
                    aria-pressed={isStickerCategoriesOpen}
                    onClick={() => setIsStickerCategoriesOpen((open) => !open)}
                    className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3a3a3a]"
                  >
                    Kategori Stiker
                  </button>
                )}
                <input
                  value={categorySearch}
                  onChange={(event) => setCategorySearch(event.target.value)}
                  type="search"
                  placeholder="Search category"
                  className="rounded-lg bg-[#262626] px-4 py-2 text-sm text-[#f5f5f5] outline-none"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[#f5f5f5]">
                <thead className="bg-[#333] text-[#ababab]">
                  <tr>
                    <th className="p-3 text-center">Position</th>
                    <th className="p-3">Icon</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 text-center">Tax</th>
                    <th className="p-3 text-center">Status</th>
                    {canManage && <th className="p-3 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {filteredCategories.map((category) => {
                    const categoryId = getCategoryId(category);
                    const position = positionOf(category);
                    // An active category is dragged to its place (not while searching).
                    const isDraggable = canManage && canReorderCategories && position > 0;
                    const isDragging = draggedCategoryId === categoryId;

                    return (
                    <tr
                      key={categoryId}
                      draggable={isDraggable}
                      onDragStart={isDraggable ? () => handleCategoryDragStart(category) : undefined}
                      onDragOver={isDraggable ? (event) => event.preventDefault() : undefined}
                      onDrop={
                        isDraggable
                          ? (event) => {
                              event.preventDefault();
                              handleCategoryDrop(category);
                            }
                          : undefined
                      }
                      onDragEnd={() => setDraggedCategoryId("")}
                      className={`border-b border-gray-600 hover:bg-[#333] ${isDraggable ? "cursor-move" : ""} ${
                        isDragging ? "bg-[#3a342b] opacity-70" : ""
                      }`}
                    >
                      <td className="p-4 text-center font-bold text-[#ababab]">
                        {position > 0 ? (
                          <span className="inline-flex items-center gap-2">
                            {isDraggable && (
                              <span aria-hidden="true" className="text-[#777]">⋮⋮</span>
                            )}
                            {position}
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td className="p-4 text-xl">{category.icon || "-"}</td>
                      <td className="p-4 font-semibold">
                        {category.name}
                        {/* No badge when the name already says Promo. */}
                        {category.isBundle &&
                          String(category.name || "").trim().toLowerCase() !== "promo" && (
                          <span className="ml-2 rounded-md bg-amber-900/50 px-2 py-0.5 text-xs font-bold text-amber-200">
                            Promo
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        {category.taxRate ?? category.tax ?? 0}%
                      </td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex rounded-md px-3 py-1 text-xs font-bold ${
                            category.isActive
                              ? "bg-green-900/60 text-green-300"
                              : "bg-red-900/60 text-red-300"
                          }`}
                        >
                          {category.isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      {canManage && (
                      <td className="p-4">
                        <div className="flex justify-center gap-4 text-sm font-semibold">
                          <button
                            type="button"
                            onClick={() => startEditCategory(category)}
                            className="text-[#a79981] hover:text-[#d6c7ae]"
                          >
                            Ubah
                          </button>
                        </div>
                      </td>
                      )}
                    </tr>
                    );
                  })}
                  {filteredCategories.length === 0 && (
                    <tr>
                      <td className="p-4 text-center text-[#ababab]" colSpan={canManage ? 6 : 5}>
                        No categories found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          {/* Which categories get a cup sticker each (was Pengaturan → Stiker). */}
          {canManage && isStickerCategoriesOpen && <StickerCategorySettings />}
        </div>
      )}

      {/* The menu form: a menu from Menu Items, a promo from Promo. */}
      {isMenuFormOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-black/70 p-4">
              <form
                id="menu-form-panel"
                onSubmit={handleSubmitMenuItem}
                className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-[#1f1f1f] p-4 pb-0 shadow-2xl scrollbar-hide"
              >
            <div className="mb-4 flex flex-col gap-2 border-b border-[#333] pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#f5f5f5]">
                  {fixedReward
                    ? `${editingMenuItem ? "Ubah" : "Atur"} menu hadiah`
                    : `${editingMenuItem ? "Ubah" : "Tambah"} ${menuFormKind === "promo" ? "Promo" : "Menu"}`}
                </h3>
                <p className="mt-1 text-sm text-[#ababab]">
                  {fixedReward
                    ? "Isi menu yang bisa dipilih pelanggan saat menukar hadiah ini di outlet ini."
                    : isBundleForm
                    ? "Isi data paket, harga, dan menu isinya."
                    : "Isi data menu, harga, dan komposisi resep."}
                </p>
              </div>
              <button
                type="button"
                onClick={resetMenuForm}
                className="w-fit rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5]"
              >
                Tutup
              </button>
            </div>
            <label className="mt-4 block text-sm font-semibold text-[#ababab]">
              Category
              <div className="mt-2">
                <CreatableSelect2
                  options={menuFormCategoryOptions}
                  value={menuForm.categoryId}
                  onSelect={(option) => updateMenuForm("categoryId", option?.id || "")}
                  placeholder="Pilih category"
                  label="Category"
                />
              </div>
            </label>
            {/* Hadiah Stamp Card: given by Tukar for the reward picked here,
                never sold from the grid. With loyalty off (Pengaturan → API)
                or the stamp card off it stays listed, disabled; the menu
                keeps its kind meanwhile. */}
            {isBundleForm && fixedReward && (
              <div className="mt-4 text-sm font-semibold text-[#ababab]">
                <span>Hadiah Stamp Card</span>
                <p
                  aria-label="Hadiah Stamp Card"
                  className="mt-2 rounded-lg border border-[#333] bg-[#1f1f1f] px-4 py-3 text-sm font-semibold text-[#f5f5f5]"
                >
                  {loyaltyRewardOptionLabel(fixedReward.stamps, loyaltyRewards)}
                </p>
              </div>
            )}
            {/* Only for a Hadiah Stamp Card promo opened from the promo list
                (one made before, or of a switched-off reward): a new promo is
                Paket biasa, a new reward menu comes from its reward's row. */}
            {isBundleForm && !fixedReward && Boolean(editingMenuItem?.isLoyaltyPromo) && (
              <div className="mt-4 text-sm font-semibold text-[#ababab]">
                <span>Jenis promo</span>
                <select
                  value={menuForm.isLoyaltyPromo ? "loyalty" : "paket"}
                  onChange={(event) => updateLoyaltyPromo(event.target.value === "loyalty")}
                  aria-label="Jenis promo"
                  className="mt-2 w-full cursor-pointer rounded-lg border border-[#3a3a3a] bg-[#262626] px-4 py-3 text-sm font-semibold text-[#f5f5f5] outline-none focus:border-[#a79981]"
                >
                  <option value="paket">Paket biasa</option>
                  {/* (API): it works through the loyalty key of Pengaturan → API. */}
                  {/* Linking a stamp card reward changes the program: admins only. */}
                  <option value="loyalty" disabled={!isLoyaltyProgramActive || !canManage}>
                    {isLoyaltyProgramActive ? "Hadiah Stamp Card (API)" : "Hadiah Stamp Card (API) · nonaktif"}
                  </option>
                </select>
                {menuForm.isLoyaltyPromo && (
                  <>
                    <span className="mt-4 block">Hadiah</span>
                    <select
                      value={menuForm.loyaltyRewardId}
                      onChange={(event) => updateMenuForm("loyaltyRewardId", event.target.value)}
                      aria-label="Hadiah Stamp Card"
                      disabled={!isLoyaltyProgramActive}
                      className={`mt-2 w-full cursor-pointer rounded-lg border border-[#3a3a3a] bg-[#262626] px-4 py-3 text-sm font-semibold outline-none focus:border-[#a79981] disabled:cursor-not-allowed disabled:opacity-60 ${
                        menuForm.loyaltyRewardId ? "text-[#f5f5f5]" : "text-amber-300"
                      }`}
                    >
                      <option value="">{isLoyaltyProgramActive ? "Pilih hadiah" : "Loyalty nonaktif"}</option>
                      {loyaltyRewardOptions.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.text}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            )}
            <label className="mt-4 block text-sm font-semibold text-[#ababab]">
              Nama Menu
              <input
                value={menuForm.name}
                onChange={(event) => updateMenuForm("name", event.target.value)}
                placeholder="Latte"
                className="mt-2 w-full rounded-lg bg-[#262626] px-4 py-3 text-sm text-[#f5f5f5] outline-none"
              />
            </label>
            {isBundleForm ? (
            <div className="mt-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#ababab]">Isi Paket</span>
                <button
                  type="button"
                  onClick={addBundleChoice}
                  className="rounded-md bg-[#333] px-3 py-1 text-xs font-bold text-[#f5f5f5]"
                >
                  + Tambah Pilihan
                </button>
              </div>
              <div className="mt-3 space-y-2">
                {menuForm.bundleItems.map((line, index) => {
                  const choiceName = line.isChoice ? choiceNameOf(line) : "";
                  const bundleMenuName = line.isChoice
                    ? `Pilihan ${choiceName || index + 1}`
                    : menuItemsById.get(String(line.menuItemId))?.name || line.name || "-";
                  const bundleMenuPrice = getBundleLinePrice(line, menuItemsById);
                  const lineQuantity = Number(line.quantity) || 0;
                  // The POS hides the package while a line has no available menu.
                  // A choice needs one available menu among those it offers.
                  const choiceMenus = line.menuItemIds?.length
                    ? offeredMenusOf(line)
                    : line.categoryId
                      ? categoryMenusOf(line.categoryId)
                      : null;
                  const isLineUnavailable = line.isChoice
                    ? Boolean(choiceMenus) && !choiceMenus.some((item) => item.isAvailable !== false)
                    : menuItemsById.get(String(line.menuItemId))?.isAvailable === false;

                  return (
                    <div
                      key={bundleLineKey(line)}
                      className="rounded-lg border border-[#333] bg-[#202020] p-2"
                    >
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_40px] items-center gap-2">
                      <div className="min-w-0 px-1">
                        <p className="truncate text-sm font-semibold text-[#f5f5f5]">
                          {bundleMenuName}
                        </p>
                        {isLineUnavailable && (
                          <p className="text-xs font-semibold text-red-300">Tidak tersedia</p>
                        )}
                      </div>
                      {/* A choice shows the HPP on each of its menus instead. */}
                      <div className="min-w-0 text-right">
                        {!line.isChoice && (
                          <>
                            <p className="truncate text-sm font-semibold text-[#ababab]">
                              {formatCurrency(bundleMenuPrice * lineQuantity)}
                            </p>
                            <p className="truncate text-xs text-amber-200">
                              HPP{" "}
                              {formatCurrency(
                                lineQuantity * hppOf(menuItemsById.get(String(line.menuItemId)))
                              )}
                            </p>
                          </>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeBundleMenu(index)}
                        aria-label={`Hapus ${bundleMenuName}`}
                        className="h-10 w-10 rounded-lg bg-[#333] text-sm font-bold text-red-300"
                      >
                        X
                      </button>
                    </div>
                    {line.isChoice && (
                      <div className="mt-2 space-y-2 px-1">
                        <input
                          value={line.label || ""}
                          onChange={(event) => setChoiceLabel(index, event.target.value)}
                          maxLength={100}
                          placeholder={choiceNameOf({ ...line, label: "" }) || "Nama pilihan (opsional)"}
                          aria-label={`Nama ${bundleMenuName}`}
                          className="w-full rounded-lg border border-transparent bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none focus:border-[#a79981]"
                        />
                        <MultiSelect2
                          options={choiceMenuOptionsOf(line)}
                          value={line.menuItemIds || []}
                          onChange={(menuItemIds) => setChoiceMenus(index, menuItemIds)}
                          placeholder="Pilih menu"
                          label={`Menu ${bundleMenuName}`}
                        />
                        {/* What the cashier gets: one menu always goes in. */}
                        {offeredMenusOf(line).length > 0 && (
                          <p className="text-xs text-[#ababab]">
                            {offeredMenusOf(line).length === 1
                              ? "1 menu: selalu ikut, kasir tidak memilih."
                              : `Kasir pilih ${lineQuantity} dari ${offeredMenusOf(line).length} menu.`}
                          </p>
                        )}
                      </div>
                    )}
                    </div>
                  );
                })}
              </div>
            </div>
            ) : (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-[#ababab]">
                  Komposisi Bahan <OptionalTag />
                </span>
                <button
                  type="button"
                  onClick={() => addMenuIngredientField()}
                  className="rounded-md bg-[#333] px-3 py-1 text-xs font-bold text-[#f5f5f5]"
                >
                  Tambah
                </button>
              </div>
              <div className="space-y-3">
                {menuForm.ingredients.map((ingredient, index) => {
                  const selectedIngredientStockItem = findIngredientItem(
                    ingredient.itemKey
                  );
                  const ingredientCost = getIngredientCost(
                    ingredient,
                    selectedIngredientStockItem
                  );
                  const isSemi = ingredient.kind === "semi";

                  return (
                    <div
                      key={index}
                      className="rounded-lg border border-[#333] bg-[#202020] p-3"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)]">
                        <div
                          role="group"
                          aria-label="Jenis bahan"
                          className="flex rounded-lg bg-[#262626] p-1"
                        >
                          {INGREDIENT_KINDS.map((kind) => (
                            <button
                              key={kind.key}
                              type="button"
                              aria-pressed={ingredient.kind === kind.key}
                              onClick={() => selectIngredientKind(index, kind.key)}
                              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-bold ${
                                ingredient.kind === kind.key
                                  ? "bg-[#a79981] text-[#101010]"
                                  : "text-[#ababab]"
                              }`}
                            >
                              {kind.label}
                            </button>
                          ))}
                        </div>
                        <CreatableSelect2
                          options={ingredientOptionsByKind[isSemi ? "semi" : "raw"]}
                          value={ingredient.itemKey}
                          onSelect={(option) =>
                            selectIngredientStockItem(index, option?.id || "")
                          }
                          placeholder={isSemi ? "Pilih bahan olahan" : "Pilih bahan baku"}
                          label="Stok bahan"
                          maxResults={5}
                          notFound={ingredientNotFound(isSemi ? "semi" : "raw")}
                        />
                        <input
                          value={getCogsDisplay(selectedIngredientStockItem)}
                          disabled
                          aria-label="COGS sekarang"
                          className="min-w-0 rounded-lg bg-[#262626] px-3 py-3 text-sm font-semibold text-[#f5f5f5] outline-none disabled:opacity-100"
                        />
                      </div>
                      {!isSemi && (
                        <div className="mt-2">
                          <ServiceScopeToggle
                            value={appliesToOf(ingredient)}
                            onChange={(scope) => updateMenuIngredient(index, "appliesTo", scope)}
                          />
                        </div>
                      )}
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_84px_minmax(0,0.8fr)_42px]">
                        <input
                          value={ingredient.quantity}
                          onChange={(event) =>
                            updateMenuIngredient(
                              index,
                              "quantity",
                              event.target.value
                            )
                          }
                          type="number"
                          min="0"
                          step="0.001"
                          placeholder={isSemi ? "Jumlah porsi, mis. 1" : "Gramasi"}
                          aria-label="Jumlah bahan"
                          className="min-w-0 rounded-lg bg-[#262626] px-3 py-3 text-sm text-[#f5f5f5] outline-none"
                        />
                        <input
                          value={selectedIngredientStockItem?.unit || ""}
                          disabled
                          placeholder={isSemi ? "porsi" : "gr"}
                          aria-label="Satuan bahan"
                          className="min-w-0 rounded-lg bg-[#262626] px-3 py-3 text-sm font-semibold text-[#ababab] outline-none disabled:opacity-100"
                        />
                        <div className="group relative flex min-w-0 items-center rounded-lg bg-[#262626]">
                          <input
                            value={formatCurrency(ingredientCost)}
                            disabled
                            aria-label="Cost bahan"
                            className="min-w-0 flex-1 bg-transparent px-3 py-3 pr-10 text-sm font-semibold text-[#f5f5f5] outline-none disabled:opacity-100"
                          />
                          <button
                            type="button"
                            title={getIngredientCostDescription(
                              ingredient,
                              selectedIngredientStockItem,
                              ingredientCost
                            )}
                            className="absolute right-3 inline-flex h-5 w-5 items-center justify-center text-[#f5f5f5] outline-none"
                            aria-label="Keterangan perhitungan cost"
                          >
                            <MdErrorOutline size={18} />
                          </button>
                          <span className="pointer-events-none absolute bottom-[calc(100%+8px)] right-0 z-20 hidden w-72 rounded-lg border border-[#444] bg-[#151515] px-3 py-2 text-xs font-semibold leading-relaxed text-[#f5f5f5] shadow-xl group-hover:block group-focus-within:block">
                            {getIngredientCostDescription(
                              ingredient,
                              selectedIngredientStockItem,
                              ingredientCost
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeMenuIngredientField(index)}
                          className="w-10 rounded-lg bg-[#333] text-sm font-bold text-red-300"
                        >
                          X
                        </button>
                      </div>
                      {isSemi && selectedIngredientStockItem && (
                        <div className="mt-2 space-y-2">
                          {(ingredient.substitutes || []).map((substitute, substituteIndex) => (
                              <div
                                key={substituteIndex}
                                className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,0.8fr)_42px] sm:items-center"
                              >
                                <span className="text-xs font-bold text-[#d6c7ae]">Pilihan</span>
                                <CreatableSelect2
                                  options={substituteOptionsByKey[ingredient.itemKey] || []}
                                  value={substitute.itemKey}
                                  onSelect={(option) =>
                                    updateIngredientSubstitute(index, substituteIndex, "itemKey", option?.id || "")
                                  }
                                  placeholder="Pilih bahan olahan"
                                  label={`Pilihan ${selectedIngredientStockItem.name}`}
                                  maxResults={5}
                                />
                                <div className="flex min-w-0 overflow-hidden rounded-lg bg-[#262626]">
                                  <span className="flex shrink-0 items-center pl-3 pr-1 text-sm font-bold text-[#a79981]">
                                    +Rp
                                  </span>
                                  <input
                                    value={substitute.extraPrice}
                                    onChange={(event) =>
                                      updateIngredientSubstitute(index, substituteIndex, "extraPrice", event.target.value)
                                    }
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0"
                                    aria-label="Tambahan harga pilihan"
                                    className="min-w-0 w-full bg-transparent py-3 pr-3 text-sm text-[#f5f5f5] outline-none placeholder:text-[#5a5a5a]"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeIngredientSubstitute(index, substituteIndex)}
                                  aria-label="Hapus pilihan"
                                  className="min-h-[44px] w-10 rounded-lg bg-[#333] text-sm font-bold text-red-300"
                                >
                                  X
                                </button>
                              </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => addIngredientSubstitute(index)}
                            className="text-xs font-bold text-[#d6c7ae] hover:text-[#f5f5f5]"
                          >
                            + Pilihan
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-[#777]">
                Boleh kosong. Dipakai sebagai catatan resep dan pengurangan stok otomatis.
              </p>
              <div aria-label="Ringkasan HPP" className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#262626] p-3 text-sm">
                {[
                  ["Harga jual", parseMoneyInput(menuForm.regularPrice), "text-[#f5f5f5]"],
                  ["HPP Dine In", autoHppCost, "text-amber-200"],
                  ["HPP Take Away", roundMoney(autoTakeAwayCostTotal), "text-amber-200"],
                ].map(([label, value, color]) => (
                  <div key={label}>
                    <span className="block text-xs text-[#ababab]">{label}</span>
                    <span className={`font-bold ${color}`}>{formatCurrency(value)}</span>
                  </div>
                ))}
              </div>
            </div>
            )}
            {isRewardMenuForm ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-lg bg-[#262626] px-4 py-3">
                <span className="text-sm font-semibold text-[#ababab]">Harga</span>
                <span aria-label="Harga hadiah" className="text-sm font-bold text-emerald-300">
                  Gratis – otomatis saat ditukar
                </span>
              </div>
            ) : (
            <>
            <div className="mt-4">
              <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm font-semibold text-[#ababab]">
                  Harga
                </span>
                <label className="flex w-fit items-center gap-3 text-sm font-bold text-[#ababab]">
                  <span>Include online platform</span>
                  <input
                    type="checkbox"
                    checked={Boolean(menuForm.includeOnlinePlatform)}
                    onChange={(event) =>
                      setMenuForm((current) => ({
                        ...current,
                        includeOnlinePlatform: event.target.checked,
                        onlinePrice: event.target.checked
                          ? current.onlinePrice
                          : "",
                      }))
                    }
                    className="peer sr-only"
                  />
                  <span className="relative h-7 w-12 rounded-full bg-[#333] transition after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-[#f5f5f5] after:transition peer-checked:bg-[#a79981] peer-checked:after:translate-x-5" />
                </label>
              </div>
              <div
                className={`grid grid-cols-1 gap-3 ${
                  menuForm.includeOnlinePlatform || isBundleForm ? "sm:grid-cols-2" : ""
                }`}
              >
                <label className="block text-sm font-semibold text-[#ababab]">
                  {isBundleForm ? "Harga" : "Harga Reguler"}
                  <div className="mt-2 flex overflow-hidden rounded-lg bg-[#262626]">
                    <span className="flex shrink-0 items-center px-4 text-sm font-bold text-[#a79981]">
                      Rp
                    </span>
                    <input
                      value={menuForm.regularPrice}
                      onChange={(event) =>
                        updateMenuForm("regularPrice", event.target.value)
                      }
                      aria-label={isBundleForm ? "Harga" : "Harga Reguler"}
                      type="text"
                      inputMode="decimal"
                      placeholder="18000"
                      className="min-w-0 w-full bg-transparent py-3 pr-4 text-sm text-[#f5f5f5] outline-none placeholder:text-[#5a5a5a]"
                    />
                  </div>
                </label>
                {isBundleForm && (
                  <label className="block text-sm font-semibold text-[#ababab]">
                    Diskon (%) <OptionalTag />
                    <div className="mt-2 flex overflow-hidden rounded-lg bg-[#262626]">
                      <input
                        value={menuForm.discountPercent}
                        onChange={(event) => updateMenuForm("discountPercent", event.target.value)}
                        aria-label="Diskon (%)"
                        type="text"
                        inputMode="decimal"
                        placeholder="0"
                        className="min-w-0 w-full bg-transparent py-3 pl-4 text-sm text-[#f5f5f5] outline-none placeholder:text-[#5a5a5a]"
                      />
                      <span className="flex shrink-0 items-center px-4 text-sm font-bold text-[#a79981]">
                        %
                      </span>
                    </div>
                  </label>
                )}
                {menuForm.includeOnlinePlatform && (
                  <label className="block text-sm font-semibold text-sky-200">
                    Harga Online
                    <div className="mt-2 flex overflow-hidden rounded-lg border border-sky-500/30 bg-sky-500/10">
                      <span className="flex shrink-0 items-center px-4 text-sm font-bold text-sky-200">
                        Rp
                      </span>
                      <input
                        value={menuForm.onlinePrice}
                        onChange={(event) =>
                          updateMenuForm("onlinePrice", event.target.value)
                        }
                        type="text"
                        inputMode="decimal"
                        placeholder="21000"
                        className="min-w-0 w-full bg-transparent py-3 pr-4 text-sm text-[#f5f5f5] outline-none"
                      />
                    </div>
                  </label>
                )}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-2">
              {!HIDE_AUTO_HPP_FIELD && (
                <label className="block text-sm font-semibold text-amber-200">
                  HPP <span className="text-xs text-[#777]">(Auto)</span>
                  <div className="mt-2 flex overflow-hidden rounded-lg border border-amber-500/30 bg-amber-500/10">
                    <span className="flex shrink-0 items-center px-4 text-sm font-bold text-amber-200">
                      Rp
                    </span>
                    <input
                      value={formatMoneyDisplay(autoHppCost)}
                      disabled
                      type="text"
                      placeholder="0"
                      className="min-w-0 w-full bg-transparent py-3 pr-4 text-sm text-[#f5f5f5] outline-none disabled:opacity-100"
                    />
                  </div>
                </label>
              )}
              <label className="block text-sm font-semibold text-emerald-200">
                Gross Profit{" "}
                {isGrossProfitAuto ? <span className="text-xs text-[#777]">(Auto)</span> : <OptionalTag />}
                <div className="mt-2 flex overflow-hidden rounded-lg border border-emerald-500/30 bg-emerald-500/10">
                  <span className="flex shrink-0 items-center px-4 text-sm font-bold text-emerald-200">
                    Rp
                  </span>
                  {!isGrossProfitAuto ? (
                    <input
                      value={menuForm.grossProfit}
                      onChange={(event) => updateMenuForm("grossProfit", event.target.value)}
                      type="text"
                      inputMode="decimal"
                      placeholder="0"
                      aria-label="Gross Profit"
                      className="min-w-0 w-full bg-transparent py-3 pr-4 text-sm text-[#f5f5f5] outline-none placeholder:text-[#5a5a5a]"
                    />
                  ) : (
                    <input
                      value={formatMoneyDisplay(autoGrossProfit)}
                      disabled
                      type="text"
                      placeholder="0"
                      aria-label="Gross Profit"
                      className="min-w-0 w-full bg-transparent py-3 pr-4 text-sm text-[#f5f5f5] outline-none disabled:opacity-100"
                    />
                  )}
                </div>
              </label>
            </div>
            </>
            )}
            <div className="mt-4">
              <label className="block text-sm font-semibold text-[#ababab]">
                Upload Image
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                  onChange={(event) =>
                    updateMenuForm("imageFile", event.target.files?.[0] || null)
                  }
                  className="mt-2 w-full rounded-lg bg-[#262626] px-4 py-3 text-sm text-[#f5f5f5] outline-none file:mr-3 file:rounded-md file:border-0 file:bg-[#a79981] file:px-3 file:py-2 file:text-sm file:font-bold file:text-[#101010]"
                />
              </label>
              {imagePreviewUrl ? (
                <button
                  type="button"
                  onClick={() => setIsImagePreviewOpen(true)}
                  className="mt-3 rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3d3d3d]"
                >
                  Lihat
                </button>
              ) : null}
              {menuForm.imageFile ? (
                <span className="mt-2 block truncate text-xs text-[#ababab]">
                  File baru: {menuForm.imageFile.name}
                </span>
              ) : null}
            </div>
            <label className="mt-4 block text-sm font-semibold text-[#ababab]">
              Deskripsi <OptionalTag />
              <textarea
                value={menuForm.description}
                onChange={(event) => updateMenuForm("description", event.target.value)}
                maxLength={MENU_DESCRIPTION_MAX_LENGTH}
                rows={3}
                placeholder="Espresso dengan susu segar dan gula aren"
                className="mt-2 w-full resize-y rounded-lg bg-[#262626] px-4 py-3 text-sm text-[#f5f5f5] outline-none"
              />
            </label>
            <label className="mt-4 block text-sm font-semibold text-[#ababab]">
              Status
              <div className="mt-2">
                <CreatableSelect2
                  options={menuAvailabilityOptions}
                  value={menuForm.isAvailable ? "available" : "unavailable"}
                  onSelect={(option) =>
                    updateMenuForm("isAvailable", option?.id === "available")
                  }
                  placeholder="Pilih status"
                  label="Status menu"
                />
              </div>
            </label>
            <div className="sticky bottom-0 -mx-4 mt-5 flex gap-2 border-t border-[#333] bg-[#1f1f1f] px-4 py-4">
              <button
                type="submit"
                disabled={menuItemMutation.isPending}
                className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:opacity-60"
              >
                {menuItemMutation.isPending
                  ? "Menyimpan..."
                  : editingMenuItem || fixedReward
                    ? "Simpan"
                    : "Tambah"}
              </button>
              <button
                type="button"
                onClick={resetMenuForm}
                className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5]"
              >
                Batal
              </button>
            </div>
              </form>
            </div>
          )}

      {activeSection === "promos" && (
        <div className="space-y-4">
          {/* The stamp card, its rewards and the menu each gives (Atur menu / Ubah menu). */}
          {renderPromoHeader?.({
            onEditMenu: canManage ? editMenuById : null,
            onCreateMenu: canManage ? startCreateRewardMenu : null,
            readOnly: !canManage,
          })}
          {/* The promos sold, under the stamp card: their search and Tambah Promo. */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <input
              value={promoSearch}
              onChange={(event) => setPromoSearch(event.target.value)}
              type="search"
              placeholder="Search promo"
              className="rounded-lg bg-[#1f1f1f] px-4 py-2 text-sm text-[#f5f5f5] outline-none"
            />
            <button
              type="button"
              onClick={startCreatePromo}
              className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] hover:bg-[#b7aa94]"
            >
              Tambah Promo
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {promoCards.map((item) => {
              const rewards = item.isLoyaltyPromo ? linkedRewardsOf(item.id) : [];
              const contents = bundleContentsText(item);
              // Gratis · Hadiah Stamp Card · Stamp ke-5 ..., or Rp 20.000 · diskon 20% · Online.
              const summary = item.isLoyaltyPromo
                ? [
                    "Gratis",
                    "Hadiah Stamp Card",
                    !loyaltyApi.enabled
                      ? "loyalty tidak aktif"
                      : rewards.length
                        ? rewards
                            .map((reward) =>
                              Number(reward.stamps) > 0
                                ? loyaltyRewardOptionLabel(reward.stamps, loyaltyRewards)
                                : `${reward.label} (nonaktif)`
                            )
                            .join(", ")
                        : "belum dipilih hadiahnya",
                  ]
                : [
                    formatCurrency(item.regularPrice ?? item.price),
                    Number(item.discountPercent) > 0 ? `diskon ${Number(item.discountPercent)}%` : null,
                    item.includeOnlinePlatform ? "Online" : null,
                  ];

              return (
                <SettingCard
                  key={getMenuItemId(item)}
                  icon={item.isLoyaltyPromo ? <MdRedeem size={20} /> : <MdLocalOffer size={20} />}
                  title={item.name}
                  subtitle={summary.filter(Boolean).join(" · ")}
                  note={contents}
                  warning={item.isAvailable === false ? "Tidak tersedia: tidak tampil di kasir." : null}
                  // On (top right): sold at the cashier (Tersedia); kasir see it
                  // without switching it.
                  actions={
                    <Switch
                      checked={item.isAvailable !== false}
                      onChange={(isAvailable) =>
                        availabilityMutation.mutate({ menuItemId: getMenuItemId(item), isAvailable })
                      }
                      label={item.name}
                      disabled={!canManage || availabilityMutation.isPending}
                    />
                  }
                  footer={
                    <>
                      {/* Who bought it. */}
                      <button
                        type="button"
                        onClick={() => setSalesMenu(item)}
                        aria-label={`Riwayat ${item.name}`}
                        className={`inline-flex items-center gap-1.5 ${cardButtonClass}`}
                      >
                        <MdHistory size={16} />
                        Riwayat
                      </button>
                      {canManage && (
                        <>
                          <button type="button" onClick={() => startEditMenuItem(item)} className={cardButtonClass}>
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => setMenuPendingDelete(item)}
                            className={`ml-auto ${cardDangerButtonClass}`}
                          >
                            Hapus
                          </button>
                        </>
                      )}
                    </>
                  }
                />
              );
            })}
          </div>
          {!promoCards.length && (
            <p className="rounded-lg bg-[#1f1f1f] p-6 text-center text-sm text-[#ababab]">
              {promoSearch.trim() ? "Promo tidak ditemukan." : "Belum ada promo."}
            </p>
          )}
        </div>
      )}

      {activeSection === "menus" && (
        <div className="space-y-4">
          <div className="rounded-lg bg-[#1f1f1f] p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#f5f5f5]">Menu Items</h3>
                <p className="mt-1 text-sm text-[#ababab]">
                  Daftar menu, harga reguler, harga online, HPP, dan untung kotor.
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={startCreateMenuItem}
                  className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] hover:bg-[#b7aa94]"
                >
                  Tambah Menu
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setIsServiceBulkOpen(true)}
                    className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3a3a3a]"
                  >
                    Tambah ke banyak menu
                  </button>
                )}
                <div className="min-w-[210px]">
                  <CreatableSelect2
                    options={menuCategoryFilterOptions}
                    value={menuCategoryFilter}
                    onSelect={(option) => setMenuCategoryFilter(option?.id || "")}
                    placeholder="Semua kategori"
                    label="Filter kategori"
                  />
                </div>
                <input
                  value={menuSearch}
                  onChange={(event) => setMenuSearch(event.target.value)}
                  type="search"
                  placeholder="Search menu"
                  className="rounded-lg bg-[#262626] px-4 py-2 text-sm text-[#f5f5f5] outline-none"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[#f5f5f5]">
                <thead className="bg-[#333] text-[#ababab]">
                  <tr>
                    <th className="p-3">Menu</th>
                    <th className="p-3">Category</th>
                    <th className="p-3 text-center">Online</th>
                    <th className="p-3">Harga Reguler</th>
                    <th className="p-3">Harga Online</th>
                    <th className="p-3">HPP</th>
                    <th className="p-3">Untung Kotor</th>
                    <th className="p-3" title="(Harga − HPP) ÷ Harga, untuk harga reguler dan harga online">Persentase Keuntungan</th>
                    <th className="p-3 text-center">Status</th>
                    {canManage && <th className="p-3 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody>
                  {paginatedMenuItems.map((item) => (
                    <tr
                      key={item.id || item._id}
                      className="border-b border-gray-600 hover:bg-[#333]"
                    >
                      <td className="p-4 font-semibold">
                        {item.name}
                        {(item.bundleItems?.length > 0 || item.bundleChoices?.length > 0) && (
                          <p className="mt-1 text-xs font-normal text-[#ababab]">
                            {bundleContentsText(item)}
                          </p>
                        )}
                      </td>
                      <td className="p-4">{item.category?.name || "-"}</td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex rounded-md px-3 py-1 text-xs font-bold ${
                            item.includeOnlinePlatform
                              ? "bg-sky-900/60 text-sky-300"
                              : "bg-[#333] text-[#ababab]"
                          }`}
                        >
                          {item.includeOnlinePlatform ? "Ya" : "Tidak"}
                        </span>
                      </td>
                      <td className="p-4 text-sm font-semibold">
                        {formatCurrency(item.regularPrice ?? item.price)}
                        {Number(item.discountPercent) > 0 && (
                          <p className="text-xs font-normal text-emerald-300">
                            Diskon {Number(item.discountPercent)}%
                          </p>
                        )}
                      </td>
                      <td className="p-4 text-sm font-semibold text-sky-200">
                        {item.onlinePrice === null || item.onlinePrice === undefined
                          ? "-"
                          : formatCurrency(item.onlinePrice)}
                      </td>
                      <td className="p-4 text-sm font-semibold text-amber-200">
                        {/* A package's HPP is counted per sale from its menus. */}
                        {isPackageMenu(item) ? "-" : formatCurrency(item.hppCost || item.hpp || 0)}
                        {!isPackageMenu(item) && takeAwayHppOf(item) !== Number(item.hppCost || item.hpp || 0) && (
                          <span className="mt-1 block whitespace-nowrap text-xs font-normal text-[#ababab]">
                            Take Away: {formatCurrency(takeAwayHppOf(item))}
                          </span>
                        )}
                        {/* With a Pilihan of its bahan olahan (Nasi Daun Jeruk). */}
                        {(item.ingredientChoices || []).flatMap((choice) =>
                          choice.options.map((option) => (
                            <span
                              key={`${choice.semiItemId}-${option.semiItemId}`}
                              className="mt-1 block whitespace-nowrap text-xs font-normal text-[#ababab]"
                            >
                              {option.name}: {formatCurrency(option.hppCost)}
                            </span>
                          ))
                        )}
                      </td>
                      <td className="p-4 text-sm font-semibold text-emerald-200">
                        {/* A Promo loyalty reward is given away: 0. */}
                        {formatCurrency(item.isLoyaltyPromo ? 0 : item.grossProfit || item.profit || 0)}
                      </td>
                      <td className="p-4 text-sm font-semibold">
                        {(() => {
                          const margin = marginOf(item, item.regularPrice ?? item.price);
                          const onlineMargin = marginOf(item, item.onlinePrice, takeAwayHppOf);
                          return (
                            <>
                              {margin === null ? (
                                <span className="text-[#ababab]">-</span>
                              ) : (
                                <span className={margin < 0 ? "text-red-300" : "text-emerald-200"} title={`${formatPercent(margin)} dari harga jual`}>
                                  {formatPercent(margin)}
                                </span>
                              )}
                              {onlineMargin !== null && (
                                <span
                                  className={`mt-1 block whitespace-nowrap text-xs ${onlineMargin < 0 ? "text-red-300" : "text-sky-200"}`}
                                  title={`${formatPercent(onlineMargin)} dari harga online, sebelum potongan platform`}
                                >
                                  Online {formatPercent(onlineMargin)}
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </td>
                      <td className="p-4 text-center">
                        <span
                          className={`inline-flex rounded-md px-3 py-1 text-xs font-bold ${
                            item.isAvailable
                              ? "bg-green-900/60 text-green-300"
                              : "bg-red-900/60 text-red-300"
                          }`}
                        >
                          {item.isAvailable ? "Tersedia" : "Tidak Tersedia"}
                        </span>
                      </td>
                      {canManage && (
                      <td className="p-4">
                        <div className="flex justify-center gap-4 text-sm font-semibold">
                          <button
                            type="button"
                            onClick={() => startEditMenuItem(item)}
                            className="text-[#a79981] hover:text-[#d6c7ae]"
                          >
                            Ubah
                          </button>
                          <button
                            type="button"
                            onClick={() => setMenuPendingDelete(item)}
                            className="text-red-400 hover:text-red-300"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                      )}
                    </tr>
                  ))}
                  {filteredMenuItems.length === 0 && (
                    <tr>
                      <td className="p-4 text-center text-[#ababab]" colSpan={canManage ? 10 : 9}>
                        No menu items found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-col gap-3 text-sm text-[#ababab] sm:flex-row sm:items-center sm:justify-between">
              <span>
                Showing {menuStart} - {menuEnd} of {filteredMenuItems.length}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMenuPage((page) => Math.max(1, page - 1))}
                  disabled={menuPage === 1}
                  className="rounded-lg bg-[#262626] px-3 py-2 font-bold text-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Prev
                </button>
                <span className="font-bold text-[#f5f5f5]">
                  {menuPage} / {menuTotalPages}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMenuPage((page) => Math.min(menuTotalPages, page + 1))
                  }
                  disabled={menuPage === menuTotalPages}
                  className="rounded-lg bg-[#262626] px-3 py-2 font-bold text-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {salesMenu && <PromoSalesDialog menu={salesMenu} onClose={closeSalesDialog} />}
      {isServiceBulkOpen && (
        <ServiceIngredientBulkDialog
          menus={menuItems.filter((item) => !isPromoMenu(item))}
          categories={categories.filter((category) => !category.isBundle)}
          options={ingredientOptionsByKind.raw}
          findItem={findIngredientItem}
          isSaving={serviceLinesMutation.isPending}
          onClose={() => setIsServiceBulkOpen(false)}
          onSubmit={(data) => serviceLinesMutation.mutate(data)}
        />
      )}

      {menuPendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="menu-delete-title"
            className="w-full max-w-md rounded-lg bg-[#262626] p-5 shadow-2xl"
          >
            <h3 id="menu-delete-title" className="text-xl font-bold text-[#f5f5f5]">
              Hapus menu?
            </h3>
            <p className="mt-3 text-sm leading-6 text-[#ababab]">
              <span className="font-bold text-[#f5f5f5]">{menuPendingDelete.name}</span> akan
              dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setMenuPendingDelete(null)}
                disabled={menuDeleteMutation.isPending}
                className="rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={confirmDeleteMenuItem}
                disabled={menuDeleteMutation.isPending}
                className="rounded-lg bg-red-500 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
              >
                {menuDeleteMutation.isPending ? "Menghapus..." : "Hapus"}
              </button>
            </div>
          </div>
        </div>
      )}

      {isImagePreviewOpen && imagePreviewUrl && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-[#262626] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="truncate text-base font-bold text-[#f5f5f5]">
                {menuForm.name || "Preview Image"}
              </h3>
              <button
                type="button"
                onClick={() => setIsImagePreviewOpen(false)}
                className="rounded-lg bg-[#333] px-3 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3d3d3d]"
              >
                Tutup
              </button>
            </div>
            <div className="overflow-hidden rounded-lg border border-[#333] bg-[#202020]">
              <img
                src={imagePreviewUrl}
                alt={menuForm.name ? `Preview ${menuForm.name}` : "Preview menu"}
                className="max-h-[70vh] w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}    </div>
  );
};

export default MenuManagement;
