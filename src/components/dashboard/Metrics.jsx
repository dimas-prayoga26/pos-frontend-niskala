import { useMemo, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { useSelector } from "react-redux";
import {
  FiArchive,
  FiArrowDownLeft,
  FiArrowUpRight,
  FiBookOpen,
  FiCalendar,
  FiCreditCard,
  FiDollarSign,
  FiDownload,
  FiGrid,
  FiMonitor,
  FiPackage,
  FiPlus,
  FiShoppingBag,
  FiTruck,
} from "react-icons/fi";
import { MdErrorOutline } from "react-icons/md";
import * as XLSX from "xlsx-js-style";
import {
  addDailyCash,
  getCategories,
  getMenuItems,
  getOrders,
  getPaymentSourceSpending,
  getPaymentSources,
  getRecaps,
  getStockItems,
} from "../../https";
import FundSlides from "./FundSlides";
import {
  formatCurrency,
  getOrderGrossRevenue,
  getOrderIncomeDeduction,
  getOrderItemHpp,
  getOrderNetRevenue,
  getOrdersHppTotal,
  getOrdersNetRevenueTotal,
  isCashPayment,
  isCrewOrder,
} from "../../utils";
import { getOrdersHppSplit } from "../../features/orders/utils/orderMetrics";
import CreatableSelect2 from "../shared/CreatableSelect2";

const jakartaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const toNumber = (value) => Number(value) || 0;

// Sumber Dana counts from this day on, whatever period is picked.
const FUND_START = "2026-12-01";
const FUND_START_LABEL = "1 Desember 2026";
// Which sumber dana an order's money goes to, by the source's name: cash
// sales to Uang Tunai (Kasir), QRIS and online platforms (after their fee) to
// Rek. Penjualan. Any other source (Rek. Perusahaan Niskala) gets none yet.
const fundRoleOf = (sourceName) => {
  const name = String(sourceName || "").toLowerCase();
  if (name.includes("tunai") || name.includes("kasir")) return "cash";
  if (name.includes("penjualan")) return "sales";
  return null;
};
// Rek. Penjualan without its bank: "Rek. Penjualan (Mandiri)" → "Rek. Penjualan".
const fundLabelOf = (source) =>
  fundRoleOf(source.name) === "sales" ? source.name.replace(/\s*\([^)]*\)\s*$/, "") : source.name;

const getDateKey = (value = new Date()) => {
  if (!value) return "";

  if (typeof value === "string") {
    const dateMatch = value.match(/^\d{4}-\d{2}-\d{2}/);
    if (dateMatch) return dateMatch[0];
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return jakartaDateFormatter.format(date);
};

const getMonthKey = (value = new Date()) => getDateKey(value).slice(0, 7);

const getCurrentMonthStartKey = () => `${getMonthKey()}-01`;
const getCurrentMonthEndKey = () => {
  const date = new Date();
  const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0);

  return getDateKey(monthEnd);
};

const formatRangeBadge = (startKey, endKey) => {
  if (!startKey && !endKey) return "Select date";
  if (startKey && endKey && startKey === endKey) return startKey;
  if (startKey && endKey) return `${startKey} - ${endKey}`;
  if (startKey) return `Mulai ${startKey}`;
  return `Sampai ${endKey}`;
};

const isDateKeyInRange = (dateKey, startKey, endKey) => {
  if (!dateKey) return false;
  if (startKey && dateKey < startKey) return false;
  if (endKey && dateKey > endKey) return false;
  return true;
};

const getExportItemTotal = (item) => {
  const quantity = Math.max(Number(item.quantity) || 0, 0);
  const price = toNumber(item.pricePerQuantity ?? item.price);

  return price * quantity;
};

const normalizeNominalInput = (value) => {
  const digitsOnly = String(value).replace(/\D/g, "");

  return digitsOnly || "0";
};

const formatNominalInput = (value) =>
  Number(normalizeNominalInput(value)).toLocaleString("id-ID");

const createEmptyKasForm = () => ({
  recapId: "",
  method: "cash",
  amount: "",
  note: "",
});

const kasMethodOptions = [
  { value: "cash", label: "Cash" },
  { value: "qris", label: "QRIS" },
  { value: "transfer", label: "Transfer" },
  { value: "online", label: "Saldo Online" },
];

const PERIOD_OPTIONS = [
  { value: "today", label: "Hari Ini", badge: "Hari ini" },
  { value: "last-7-days", label: "7 Hari Terakhir", badge: "7 hari" },
  { value: "last-month", label: "Bulan Ini", badge: "Bulan ini" },
  { value: "custom", label: "Select Date", badge: "Select date" },
];

const rupiahExcelFormat = '"Rp" #,##0;[Red]-"Rp" #,##0;"Rp" 0';
const EXPORT_RIGHT_ALIGNED_COLUMNS = [0, 3, 4, 5, 8, 9, 10, 11];
const EXPORT_CURRENCY_COLUMNS = [4, 5, 8, 9, 10, 11];

const excelStyles = {
  header: {
    font: { bold: true, color: { rgb: "101010" } },
    fill: { fgColor: { rgb: "A79981" } },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "806F59" } },
      right: { style: "thin", color: { rgb: "806F59" } },
      bottom: { style: "thin", color: { rgb: "806F59" } },
      left: { style: "thin", color: { rgb: "806F59" } },
    },
  },
  cell: {
    alignment: { vertical: "top", wrapText: true },
    border: {
      top: { style: "thin", color: { rgb: "D9D9D9" } },
      right: { style: "thin", color: { rgb: "D9D9D9" } },
      bottom: { style: "thin", color: { rgb: "D9D9D9" } },
      left: { style: "thin", color: { rgb: "D9D9D9" } },
    },
  },
};

const applyStyle = (worksheet, rowIndex, columnIndex, style) => {
  const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
  worksheet[address] = worksheet[address] || { t: "s", v: "" };
  worksheet[address].s = {
    ...(worksheet[address].s || {}),
    ...style,
  };
};

// Every card looks the same: one surface, the brand accent on its icon. A
// color only marks a status that needs action (tone "warning").
const CARD_CLASS = "border-[#333] bg-[#262626]";
const ICON_CLASSES = {
  neutral: "bg-[#a79981]/10 text-[#a79981]",
  warning: "bg-orange-500/15 text-orange-300",
};

const InfoTooltip = ({ label, text, size = 16 }) => (
  <span className="group relative inline-flex shrink-0">
    <button
      type="button"
      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#ababab] outline-none transition hover:text-[#f5f5f5] focus-visible:text-[#f5f5f5]"
      aria-label={`Keterangan ${label}`}
    >
      <MdErrorOutline size={size} />
    </button>
    <span
      role="tooltip"
      className="pointer-events-none absolute left-1/2 top-[calc(100%+8px)] z-20 hidden w-56 -translate-x-1/2 rounded-lg border border-[#444] bg-[#151515] px-3 py-2 text-xs font-semibold leading-relaxed text-[#f5f5f5] shadow-xl group-hover:block group-focus-within:block"
    >
      {text}
    </span>
  </span>
);

const MetricCard = ({ item, className = "" }) => {
  const Icon = item.icon;
  const iconClass = ICON_CLASSES[item.tone] || ICON_CLASSES.neutral;

  return (
    <div
      className={`min-h-[124px] rounded-lg border p-4 shadow-sm ${CARD_CLASS} ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {Icon && (
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${iconClass}`}
            >
              <Icon className="text-lg" />
            </span>
          )}
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="truncate text-sm font-bold text-[#f5f5f5]">
              {item.title}
            </p>
            {item.description && (
              <InfoTooltip label={item.title} text={item.description} />
            )}
          </div>
        </div>
        {item.action ? (
          <button
            type="button"
            onClick={item.action.onClick}
            disabled={!item.action.onClick}
            title={item.action.onClick ? item.action.label : "Segera hadir"}
            aria-label={item.action.label}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#a79981]/70 text-[#a79981] transition hover:bg-[#a79981] hover:text-[#101010] disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-[#a79981]"
          >
            <FiPlus className="text-base" />
          </button>
        ) : (
          <span className="shrink-0 rounded-md bg-[#1f1f1f] px-2 py-1 text-xs font-bold text-[#ababab]">
            {item.badge}
          </span>
        )}
      </div>
      {item.content ?? (
        <p className="mt-4 text-2xl font-bold text-[#f5f5f5]">
          {item.value}
        </p>
      )}
    </div>
  );
};

// columns: "three" for a row of three cards (Sumber Dana), else up to four.
const MetricCardSlider = ({ items, columns }) => (
  <div
    className={`mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 scrollbar-hide sm:grid sm:overflow-visible sm:pb-0 ${
      columns === "three" ? "sm:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4"
    }`}
  >
    {items.map((item) => (
      <MetricCard
        key={item.title}
        item={item}
        className="min-w-full snap-start sm:min-w-0"
      />
    ))}
  </div>
);

// pendingHppCount: notas whose HPP is still pending (Modul 2): a bahan olahan
// sold short of stock, settled by the next Catat Masak or when the day closes.
const PENDING_HPP_NOTE =
  " Nota berlabel HPP Pending terjual saat stok bahan olahan kurang; HPP-nya ditetapkan saat Catat Masak berikutnya, atau dikunci saat hari ditutup (otomatis pukul 00.00).";

const HPP_STANDAR_NOTE = "Modal bahan baku dari resep menu × jumlah menu yang terjual, tetap sejak penjualan.";
const HPP_OLAHAN_NOTE = "Modal bahan olahan (Nasi, sambal, dll.) per porsi dari biaya masak hari itu × porsi yang terjual.";

// hpp: { standar, olahan } (getOrdersHppSplit).
const ProfitFlow = ({ revenue, hpp, grossProfit, isLoading, pendingHppCount = 0 }) => {
  const steps = [
    {
      label: "Penjualan Bersih",
      value: isLoading ? "..." : formatCurrency(revenue),
      description: "Penjualan dikurangi biaya platform dan QRIS 0,7% (QRIS di atas Rp100.000).",
    },
    {
      label: "HPP Standar",
      value: isLoading ? "..." : formatCurrency(hpp.standar),
      description: HPP_STANDAR_NOTE,
    },
    {
      label: "HPP Olahan",
      value: isLoading ? "..." : formatCurrency(hpp.olahan),
      description: `${HPP_OLAHAN_NOTE}${PENDING_HPP_NOTE}`,
      note: !isLoading && pendingHppCount > 0 ? `Sementara: ${pendingHppCount} nota HPP Pending` : "",
    },
    {
      label: "Untung Kotor",
      value: isLoading ? "..." : formatCurrency(grossProfit),
      description: "Penjualan Bersih dikurangi HPP Standar dan HPP Olahan.",
    },
  ];

  return (
    <div className={`mt-5 rounded-lg border p-4 ${CARD_CLASS}`}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {steps.map((step, index) => {
          return (
            <div key={step.label} className="flex items-center gap-3">
              <div className="h-2 w-2 rounded-full bg-[#a79981]" />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="text-xs font-semibold text-[#ababab]">
                    {step.label}
                  </p>
                  <InfoTooltip
                    label={step.label}
                    text={step.description}
                    size={14}
                  />
                </div>
                <p className="truncate text-sm font-bold text-[#f5f5f5]">
                  {step.value}
                </p>
                {step.note && <p className="text-xs font-semibold text-[#f6d365]">{step.note}</p>}
              </div>
              {index < steps.length - 1 && (
                <span className="ml-auto hidden text-[#666] md:block">-</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Metrics = () => {
  const queryClient = useQueryClient();
  const currentUser = useSelector((state) => state.user);
  const isAdmin = currentUser.role?.toLowerCase() === "admin";
  const [selectedPeriod, setSelectedPeriod] = useState("last-month");
  const [customDateRange, setCustomDateRange] = useState(() => ({
    startDate: getCurrentMonthStartKey(),
    endDate: getCurrentMonthEndKey(),
  }));
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [isKasModalOpen, setIsKasModalOpen] = useState(false);
  const [kasForm, setKasForm] = useState(createEmptyKasForm);
  const {
    data: categoriesRes,
    isLoading: isCategoriesLoading,
    isError: isCategoriesError,
  } = useQuery({
    queryKey: ["categories"],
    queryFn: getCategories,
    placeholderData: keepPreviousData,
  });

  const {
    data: menuItemsRes,
    isLoading: isMenuItemsLoading,
    isError: isMenuItemsError,
  } = useQuery({
    queryKey: ["menu-items"],
    queryFn: () => getMenuItems(),
    placeholderData: keepPreviousData,
  });

  const {
    data: ordersRes,
    isLoading: isOrdersLoading,
    isError: isOrdersError,
  } = useQuery({
    queryKey: ["orders"],
    queryFn: getOrders,
    placeholderData: keepPreviousData,
  });

  const {
    data: stockItemsRes,
    isLoading: isStockItemsLoading,
    isError: isStockItemsError,
  } = useQuery({
    queryKey: ["stock-items"],
    queryFn: getStockItems,
    placeholderData: keepPreviousData,
  });

  // Sumber Dana (admins): the active sources, one slide each in Total Dana.
  const { data: paymentSourcesRes, isLoading: isPaymentSourcesLoading } = useQuery({
    queryKey: ["payment-sources", "active"],
    queryFn: () => getPaymentSources(),
    enabled: isAdmin,
  });
  const paymentSources = paymentSourcesRes?.data?.data || [];
  // Dana Keluar: belanja per source since FUND_START.
  const { data: spendingRes, isLoading: isSpendingLoading } = useQuery({
    queryKey: ["payment-source-spending", FUND_START],
    queryFn: () => getPaymentSourceSpending(FUND_START),
    enabled: isAdmin,
  });
  const spending = spendingRes?.data?.data || [];

  // Daily recaps feed the Tambah Kas picker.
  const { data: dailyRecapsRes, isError: isDailyRecapsError } = useQuery({
    queryKey: ["recaps", "daily"],
    queryFn: () => getRecaps("daily"),
    placeholderData: keepPreviousData,
  });

  const periodRange = useMemo(() => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    const todayKey = getDateKey(date);

    if (selectedPeriod === "today") {
      return { startKey: todayKey, endKey: todayKey };
    }

    if (selectedPeriod === "last-7-days") {
      date.setDate(date.getDate() - 6);
      return { startKey: getDateKey(date), endKey: todayKey };
    }

    if (selectedPeriod === "last-month") {
      date.setDate(1);
      return { startKey: getDateKey(date), endKey: getCurrentMonthEndKey() };
    }

    if (selectedPeriod === "custom") {
      const startKey = customDateRange.startDate;
      const endKey = customDateRange.endDate;

      if (startKey && endKey && startKey > endKey) {
        return { startKey: endKey, endKey: startKey };
      }

      return { startKey, endKey };
    }

    return { startKey: getCurrentMonthStartKey(), endKey: getCurrentMonthEndKey() };
  }, [customDateRange.endDate, customDateRange.startDate, selectedPeriod]);
  const activePeriod = useMemo(() => {
    const period =
      PERIOD_OPTIONS.find((item) => item.value === selectedPeriod) ||
      PERIOD_OPTIONS[2];

    if (selectedPeriod !== "custom") return period;

    return {
      ...period,
      badge: formatRangeBadge(periodRange.startKey, periodRange.endKey),
    };
  }, [selectedPeriod, periodRange.endKey, periodRange.startKey]);

  const totalCategories = categoriesRes?.data?.data?.length || 0;
  const menuItems = menuItemsRes?.data?.data || [];
  const totalDishes = menuItems.length;
  const orders = useMemo(() => ordersRes?.data?.data || [], [ordersRes]);
  const stockItems = stockItemsRes?.data?.data || [];
  const dailyRecaps = useMemo(
    () => dailyRecapsRes?.data?.data || [],
    [dailyRecapsRes]
  );
  const dailyRecapOptions = useMemo(
    () =>
      dailyRecaps.map((recap) => ({
        value: String(recap.id || recap._id),
        label: getDateKey(recap.recapDate),
        description: `${
          recap.shiftOfficer || recap.shiftOfficerName || "Petugas"
        } - ${formatCurrency(recap.totalRevenue)}`,
      })),
    [dailyRecaps]
  );
  const addKasMutation = useMutation({
    mutationFn: addDailyCash,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recaps"] });
      enqueueSnackbar("Kas berhasil ditambahkan", { variant: "success" });
      setKasForm(createEmptyKasForm());
      setIsKasModalOpen(false);
    },
    onError: (error) => {
      enqueueSnackbar(
        error?.response?.data?.message || "Gagal menambahkan kas",
        { variant: "error" }
      );
    },
  });
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const orderDateKey = getDateKey(order.orderDate);

      return isDateKeyInRange(
        orderDateKey,
        periodRange.startKey,
        periodRange.endKey
      );
    });
  }, [orders, periodRange]);
  const isCateringOrder = (order) => {
    return (
      Boolean(order.cateringDetails) ||
      order.orderType === "Catering" ||
      order.items?.some((item) => item.categoryName === "Catering")
    );
  };
  const cateringRevenue = filteredOrders.reduce((total, order) => {
    if (!isCateringOrder(order)) return total;

    return total + getOrderNetRevenue(order);
  }, 0);
  const offlineRevenue = filteredOrders.reduce((total, order) => {
    if (order.orderType === "Online" || isCateringOrder(order)) return total;

    return total + getOrderNetRevenue(order);
  }, 0);
  const onlineRevenue = filteredOrders.reduce((total, order) => {
    if (order.orderType !== "Online" || isCateringOrder(order)) return total;

    return total + getOrderNetRevenue(order);
  }, 0);
  const periodRevenue = cateringRevenue + offlineRevenue + onlineRevenue;
  const stockNeedsOrder = stockItems.filter(
    (item) => item.status === "HARUS ORDER"
  ).length;
  // Same source as Rekap New: every order in the period, recapped or not.
  // A Konsumsi Crew sells nothing: its HPP is a crew cost, not the sales'.
  const salesOrders = filteredOrders.filter((order) => !isCrewOrder(order));
  const netRevenueTotal = getOrdersNetRevenueTotal(salesOrders);
  const materialSpendTotal = getOrdersHppTotal(salesOrders, menuItems);
  const hppSplit = getOrdersHppSplit(salesOrders, menuItems);
  const pendingHppCount = salesOrders.filter((order) => order.hppStatus === "pending").length;
  const grossProfitTotal = netRevenueTotal - materialSpendTotal;
  const isLoading =
    isOrdersLoading ||
    isCategoriesLoading ||
    isMenuItemsLoading ||
    isStockItemsLoading;
  const isProfitLoading = isOrdersLoading || isMenuItemsLoading;
  const isExportDisabled = isOrdersLoading || isMenuItemsLoading;
  const hasError =
    isOrdersError ||
    isCategoriesError ||
    isMenuItemsError ||
    isStockItemsError ||
    isDailyRecapsError;

  const transactionMetrics = [
    {
      title: "Total Penjualan",
      value: isLoading ? "..." : formatCurrency(periodRevenue),
      badge: activePeriod.badge,
      description: "Sudah dipotong QRIS 0,7% (di atas Rp100.000) dan biaya platform.",
      icon: FiDollarSign,
    },
    {
      title: "Penjualan Catering",
      value: isLoading ? "..." : formatCurrency(cateringRevenue),
      badge: activePeriod.badge,
      description: "Order paket dan acara. Sudah dipotong QRIS 0,7% jika bayar QRIS di atas Rp100.000.",
      icon: FiTruck,
    },
    {
      title: "Penjualan Offline",
      value: isLoading ? "..." : formatCurrency(offlineRevenue),
      badge: activePeriod.badge,
      description: "Sudah dipotong QRIS 0,7% jika bayar QRIS di atas Rp100.000.",
      icon: FiShoppingBag,
    },
    {
      title: "Penjualan Online",
      value: isLoading ? "..." : formatCurrency(onlineRevenue),
      badge: activePeriod.badge,
      description: "Sudah dipotong biaya platform.",
      icon: FiMonitor,
    },
  ];

  // Sumber Dana (admins), since FUND_START: Dana Masuk is the sales (net of
  // the QRIS fee and the platform's cut, as Total Penjualan; Konsumsi Crew
  // brings nothing), cash to the kasir and the rest to Rek. Penjualan; Dana
  // Keluar the belanja paid from each source; Total Dana masuk minus keluar.
  // Each card slides through all sources, then each one. The "+" actions are
  // not wired yet (Segera hadir).
  const fundIncome = orders.reduce(
    (income, order) => {
      if (isCrewOrder(order) || getDateKey(order.orderDate) < FUND_START) return income;
      const role = order.orderType !== "Online" && isCashPayment(order.paymentMethod) ? "cash" : "sales";
      income[role] += getOrderNetRevenue(order);
      return income;
    },
    { cash: 0, sales: 0 }
  );
  const spendingBySource = new Map(spending.map((row) => [String(row.paymentSourceId), toNumber(row.total)]));
  const fundRows = paymentSources.map((source) => {
    const role = fundRoleOf(source.name);
    const incoming = role ? fundIncome[role] : 0;
    const outgoing = spendingBySource.get(String(source.id)) || 0;
    return { key: source.id, label: fundLabelOf(source), incoming, outgoing, total: incoming - outgoing };
  });
  const isFundLoading = isPaymentSourcesLoading || isSpendingLoading || isOrdersLoading;
  const fundSlides = (field) => [
    {
      key: "all",
      label: "Semua sumber dana",
      value: isFundLoading ? "..." : formatCurrency(fundRows.reduce((sum, row) => sum + row[field], 0)),
    },
    ...fundRows.map((row) => ({
      key: row.key,
      label: row.label,
      value: isFundLoading ? "..." : formatCurrency(row[field]),
    })),
  ];
  const fundMetrics = [
    {
      title: "Total Dana",
      description: `Dana masuk dikurangi dana keluar sejak ${FUND_START_LABEL}.`,
      icon: FiCreditCard,
      action: { label: "Tambah sumber dana" },
      content: <FundSlides label="Sumber dana" slides={fundSlides("total")} />,
    },
    {
      title: "Dana Masuk",
      description:
        "Penjualan: tunai ke Uang Tunai (Kasir); QRIS (dipotong 0,7% di atas Rp100.000) dan platform online (dipotong biaya platform) ke Rek. Penjualan.",
      icon: FiArrowDownLeft,
      action: { label: "Tambah dana masuk" },
      content: <FundSlides label="Dana masuk per sumber" slides={fundSlides("incoming")} />,
    },
    {
      title: "Dana Keluar",
      description: "Belanja yang sudah diposting, dari sumber dana yang membayarnya.",
      icon: FiArrowUpRight,
      action: { label: "Tambah dana keluar" },
      content: <FundSlides label="Dana keluar per sumber" slides={fundSlides("outgoing")} />,
    },
  ];

  const operationalMetrics = [
    {
      title: "Perlu Belanja Stok",
      value: isStockItemsLoading ? "..." : stockNeedsOrder,
      badge: "Restock",
      description: "Bahan yang sudah di bawah batas aman.",
      icon: FiPackage,
      // Orange only while some bahan is due; otherwise like every card.
      tone: stockNeedsOrder > 0 ? "warning" : "neutral",
    },
    {
      title: "Jenis Bahan",
      value: isStockItemsLoading ? "..." : stockItems.length,
      badge: "Aktif",
      description: "Daftar bahan yang tercatat.",
      icon: FiArchive,
    },
    {
      title: "Kategori Menu",
      value: isCategoriesLoading ? "..." : totalCategories,
      badge: "Aktif",
      description: "Kelompok menu yang tersedia.",
      icon: FiGrid,
    },
    {
      title: "Total Menu",
      value: isMenuItemsLoading ? "..." : totalDishes,
      badge: "Aktif",
      description: "Menu yang masuk master data.",
      icon: FiBookOpen,
    },
  ];

  const openKasModal = () => {
    if (!dailyRecapOptions.length) {
      enqueueSnackbar("Belum ada rekap harian untuk ditambahkan kas.", {
        variant: "warning",
      });
      return;
    }

    setKasForm({
      ...createEmptyKasForm(),
      recapId: dailyRecapOptions[0].value,
    });
    setIsKasModalOpen(true);
  };

  const updateKasForm = (field, value) => {
    setKasForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const submitKasForm = (event) => {
    event.preventDefault();

    const amount = Number(normalizeNominalInput(kasForm.amount));

    if (!kasForm.recapId) {
      enqueueSnackbar("Pilih rekap harian terlebih dahulu.", {
        variant: "warning",
      });
      return;
    }

    if (amount <= 0) {
      enqueueSnackbar("Nominal kas harus lebih dari 0.", {
        variant: "warning",
      });
      return;
    }

    addKasMutation.mutate({
      recapId: kasForm.recapId,
      method: kasForm.method,
      amount,
      note: kasForm.note,
    });
  };

  const handleExportMetrics = () => {
    const todayKey = getDateKey();
    const headers = [
      "No",
      "Tanggal",
      "Nama Menu",
      "Jumlah",
      " Harga ",
      " Total Harga ",
      "Jenis Pembayaran",
      " Platform ",
      " Potongan Pendapatan ",
      " Pendapatan Bersih ",
      " HPP ",
      " Keuntungan ",
    ];
    const sortedOrders = [...filteredOrders].sort(
      (firstOrder, secondOrder) =>
        new Date(firstOrder.orderDate) - new Date(secondOrder.orderDate)
    );
    const reportRows = [];
    let rowNumber = 1;

    sortedOrders.forEach((order) => {
      const paymentMethod = order.paymentMethod || "-";
      const platformName =
        order.orderType === "Online" ? order.orderPlatform || "-" : "-";
      const orderItems = order.items || [];
      const orderItemsTotal = orderItems.reduce(
        (total, item) => total + getExportItemTotal(item),
        0
      );
      const grossRevenue = getOrderGrossRevenue(order);
      const incomeDeductionTotal = getOrderIncomeDeduction(order, grossRevenue);

      orderItems.forEach((item) => {
        const quantity = Math.max(Number(item.quantity) || 0, 0);
        const price = toNumber(item.pricePerQuantity ?? item.price);
        const totalPrice = price * quantity;
        const platformFee =
          orderItemsTotal > 0
            ? (totalPrice / orderItemsTotal) * incomeDeductionTotal
            : 0;
        const netRevenue =
          orderItemsTotal > 0
            ? getOrderNetRevenue(order, grossRevenue) *
              (totalPrice / orderItemsTotal)
            : 0;
        const hpp = getOrderItemHpp(item, menuItems) * quantity;

        reportRows.push([
          rowNumber,
          getDateKey(order.orderDate),
          item.name || "-",
          quantity,
          price,
          totalPrice,
          paymentMethod,
          platformName,
          platformFee,
          netRevenue,
          hpp,
          netRevenue - hpp,
        ]);
        rowNumber += 1;
      });
    });

    const totalNetRevenue = reportRows.reduce(
      (total, row) => total + toNumber(row[9]),
      0
    );
    const totalPlatformFee = reportRows.reduce(
      (total, row) => total + toNumber(row[8]),
      0
    );
    const totalHpp = reportRows.reduce(
      (total, row) => total + toNumber(row[10]),
      0
    );
    const totalProfit = reportRows.reduce(
      (total, row) => total + toNumber(row[11]),
      0
    );

    reportRows.push([
      "",
      "",
      "",
      "",
      "",
      "",
      "TOTAL",
      totalPlatformFee,
      totalNetRevenue,
      totalHpp,
      totalProfit,
    ]);

    const periodLabel =
      selectedPeriod === "custom"
        ? formatRangeBadge(periodRange.startKey, periodRange.endKey)
        : activePeriod.label;
    const worksheetRows = [
      [`LAPORAN KEUANGAN NISKALA CAFE - ${periodLabel}`],
      headers,
      ...reportRows,
    ];
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetRows);
    const lastRowIndex = worksheetRows.length - 1;
    const lastColumnIndex = headers.length - 1;
    const lastDataRowIndex = Math.max(lastRowIndex - 1, 1);

    worksheet["!cols"] = [
      { wch: 6 },
      { wch: 14 },
      { wch: 28 },
      { wch: 10 },
      { wch: 14 },
      { wch: 16 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 14 },
      { wch: 16 },
    ];
    worksheet["!rows"] = worksheetRows.map((_, rowIndex) => ({
      hpt: rowIndex === 0 ? 28 : rowIndex === 1 ? 24 : 21,
    }));
    worksheet["!merges"] = [
      {
        s: { r: 0, c: 0 },
        e: { r: 0, c: lastColumnIndex },
      },
    ];
    worksheet["!autofilter"] = {
      ref: XLSX.utils.encode_range({
        s: { r: 1, c: 0 },
        e: { r: lastDataRowIndex, c: lastColumnIndex },
      }),
    };
    worksheet["!freeze"] = { xSplit: 0, ySplit: 2 };
    worksheet["!views"] = [{ state: "frozen", xSplit: 0, ySplit: 2 }];

    applyStyle(worksheet, 0, 0, {
      font: { bold: true, sz: 15, color: { rgb: "FFFFFF" } },
      fill: { fgColor: { rgb: "1F4E3D" } },
      alignment: { horizontal: "center", vertical: "center" },
    });

    headers.forEach((_, columnIndex) => {
      applyStyle(worksheet, 1, columnIndex, {
        ...excelStyles.header,
        alignment: {
          horizontal: "center",
          vertical: "center",
          wrapText: true,
        },
      });
    });

    for (let rowIndex = 2; rowIndex <= lastRowIndex; rowIndex += 1) {
      for (let columnIndex = 0; columnIndex <= lastColumnIndex; columnIndex += 1) {
        const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex });
        const isTotalRow = rowIndex === lastRowIndex;
        const isEvenDataRow = (rowIndex - 2) % 2 === 0;
        const baseDataStyle = {
          ...excelStyles.cell,
          fill: {
            fgColor: {
              rgb: isEvenDataRow ? "FFFFFF" : "F7F3EC",
            },
          },
        };
        const totalRowStyle = {
          ...excelStyles.header,
          fill: { fgColor: { rgb: "D9EAD3" } },
          font: { bold: true, color: { rgb: "1F1F1F" } },
        };

        applyStyle(
          worksheet,
          rowIndex,
          columnIndex,
          isTotalRow ? totalRowStyle : baseDataStyle
        );

        if (EXPORT_RIGHT_ALIGNED_COLUMNS.includes(columnIndex)) {
          worksheet[address].s = {
            ...(worksheet[address].s || {}),
            alignment: {
              horizontal: "right",
              vertical: "center",
              wrapText: true,
            },
          };
        }

        if ([1, 6, 7].includes(columnIndex)) {
          worksheet[address].s = {
            ...(worksheet[address].s || {}),
            alignment: {
              horizontal: "center",
              vertical: "center",
              wrapText: true,
            },
          };
        }

        if ([0, 3].includes(columnIndex)) {
          worksheet[address].z = "#,##0";
        }

        if (EXPORT_CURRENCY_COLUMNS.includes(columnIndex)) {
          worksheet[address].z = rupiahExcelFormat;
        }
      }
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, "Sheet1");
    XLSX.writeFile(workbook, `Laporan-Keuangan-Niskala-${todayKey}.xlsx`);
  };

  return (
    <div className="container mx-auto py-2 px-4 md:px-6">
      <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4">
        <div>
          <h2 className="font-semibold text-[#f5f5f5] text-xl">
            Ringkasan Usaha
          </h2>
          <p className="text-sm text-[#ababab]">
            Gambaran cepat penjualan, untung, stok, dan menu.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          {isAdmin && (
            <button
              type="button"
              onClick={openKasModal}
              className="flex items-center justify-center gap-2 rounded-md border border-[#a79981]/70 px-4 py-2 text-sm font-bold text-[#a79981] transition hover:bg-[#a79981] hover:text-[#101010]"
            >
              <FiPlus className="text-base" />
              Tambah Kas
            </button>
          )}
          <button
            type="button"
            onClick={handleExportMetrics}
            disabled={isExportDisabled}
            className="flex items-center justify-center gap-2 rounded-md bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] transition hover:bg-[#b7aa94] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FiDownload className="text-base" />
            Export
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsPeriodOpen((current) => !current)}
              className="flex min-w-full items-center justify-between gap-3 rounded-md bg-[#1a1a1a] px-4 py-2 text-[#f5f5f5] sm:min-w-[150px]"
            >
              <span>{activePeriod.label}</span>
              <svg
                className={`h-3 w-3 transition-transform ${
                  isPeriodOpen ? "rotate-180" : ""
                }`}
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="4"
              >
                <path d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {isPeriodOpen && (
              <div className="absolute right-0 top-[calc(100%+8px)] z-20 w-full min-w-44 overflow-hidden rounded-lg border border-[#333] bg-[#1a1a1a] shadow-2xl shadow-black/40 sm:w-72">
                {PERIOD_OPTIONS.map((period) => (
                  <button
                    key={period.value}
                    type="button"
                    onClick={() => {
                      setSelectedPeriod(period.value);
                      if (period.value !== "custom") {
                        setIsPeriodOpen(false);
                      }
                    }}
                    className={`block w-full px-4 py-3 text-left text-sm font-semibold hover:bg-[#262626] ${
                      selectedPeriod === period.value
                        ? "bg-[#a79981] text-[#101010]"
                        : "text-[#f5f5f5]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {period.value === "custom" && <FiCalendar />}
                      {period.label}
                    </span>
                  </button>
                ))}
                {selectedPeriod === "custom" && (
                  <div className="space-y-3 border-t border-[#333] p-4">
                    <label className="block text-xs font-semibold text-[#ababab]">
                      Dari
                      <input
                        type="date"
                        value={customDateRange.startDate}
                        onChange={(event) =>
                          setCustomDateRange((current) => ({
                            ...current,
                            startDate: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-[#333] bg-[#101010] px-3 py-2 text-sm font-semibold text-[#f5f5f5] outline-none transition focus:border-[#a79981]"
                      />
                    </label>
                    <label className="block text-xs font-semibold text-[#ababab]">
                      Sampai
                      <input
                        type="date"
                        value={customDateRange.endDate}
                        onChange={(event) =>
                          setCustomDateRange((current) => ({
                            ...current,
                            endDate: event.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-md border border-[#333] bg-[#101010] px-3 py-2 text-sm font-semibold text-[#f5f5f5] outline-none transition focus:border-[#a79981]"
                      />
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {isAdmin && (
        <section className="mt-8" aria-label="Sumber Dana">
          <div>
            <h2 className="font-semibold text-[#f5f5f5] text-xl">Sumber Dana</h2>
            <p className="text-sm text-[#ababab]">Dana masuk dan keluar sejak {FUND_START_LABEL}.</p>
          </div>
          <MetricCardSlider items={fundMetrics} columns="three" />
        </section>
      )}

      <div className={isAdmin ? "mt-12" : "mt-8"}>
        <div>
          <h2 className="font-semibold text-[#f5f5f5] text-xl">Penjualan</h2>
          <p className="text-sm text-[#ababab]">
            Uang masuk dari semua channel penjualan.
          </p>
        </div>
        <MetricCardSlider items={transactionMetrics} />
      </div>

      <div className="flex flex-col justify-between mt-12">
        <div>
          <h2 className="font-semibold text-[#f5f5f5] text-xl">Keuntungan</h2>
          <p className="text-sm text-[#ababab]">
            Dihitung dari semua pesanan di periode ini, sama seperti Rekap New.
          </p>
        </div>

        <ProfitFlow
          revenue={netRevenueTotal}
          hpp={hppSplit}
          grossProfit={grossProfitTotal}
          isLoading={isProfitLoading}
          pendingHppCount={pendingHppCount}
        />
      </div>

      <div className="flex flex-col justify-between mt-12">
        <div>
          <h2 className="font-semibold text-[#f5f5f5] text-xl">Stok & Menu</h2>
          <p className="text-sm text-[#ababab]">
            Ringkasan bahan, kategori, dan daftar menu.
          </p>
          {hasError && (
            <p className="text-sm text-red-400 mt-1">
              Beberapa data belum bisa dimuat. Pastikan backend dan MySQL aktif.
            </p>
          )}
        </div>

        <MetricCardSlider items={operationalMetrics} />
      </div>

      {isKasModalOpen && isAdmin && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-lg bg-[#262626] p-5 text-[#f5f5f5] shadow-2xl shadow-black/50">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold">Tambah Kas</h3>
                <p className="mt-1 text-sm text-[#ababab]">
                  Tambahkan uang masuk ke rekap harian yang sudah dibuat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsKasModalOpen(false)}
                className="rounded-md bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] transition hover:bg-[#404040]"
              >
                Tutup
              </button>
            </div>

            <form onSubmit={submitKasForm} className="mt-5 space-y-4">
              <label className="block">
                <span className="text-sm font-bold text-[#bcbcbc]">
                  Tanggal rekap
                </span>
                <div className="mt-2">
                  <CreatableSelect2
                    options={dailyRecapOptions.map((recap) => ({
                      id: recap.value,
                      text: `${recap.label} - ${recap.description}`,
                    }))}
                    value={kasForm.recapId}
                    onSelect={(option) => updateKasForm("recapId", option?.id || "")}
                    placeholder="Pilih tanggal rekap"
                    label="Tanggal rekap"
                  />
                </div>
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-bold text-[#bcbcbc]">
                    Jenis kas
                  </span>
                  <div className="mt-2">
                    <CreatableSelect2
                      options={kasMethodOptions.map((method) => ({
                        id: method.value,
                        text: method.label,
                      }))}
                      value={kasForm.method}
                      onSelect={(option) => updateKasForm("method", option?.id || "")}
                      placeholder="Pilih jenis kas"
                      label="Jenis kas"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-sm font-bold text-[#bcbcbc]">
                    Nominal kas
                  </span>
                  <div className="mt-2 flex rounded-md border border-[#333] bg-[#202020] focus-within:border-[#a79981]">
                    <span className="flex items-center px-4 text-sm font-bold text-[#a79981]">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatNominalInput(kasForm.amount)}
                      onChange={(event) =>
                        updateKasForm(
                          "amount",
                          normalizeNominalInput(event.target.value)
                        )
                      }
                      className="min-w-0 flex-1 bg-transparent py-3 pr-4 text-sm font-bold text-[#f5f5f5] outline-none"
                      placeholder="0"
                    />
                  </div>
                </label>
              </div>

              <label className="block">
                <span className="text-sm font-bold text-[#bcbcbc]">
                  Catatan
                </span>
                <textarea
                  value={kasForm.note}
                  onChange={(event) => updateKasForm("note", event.target.value)}
                  className="mt-2 h-24 w-full resize-none rounded-md border border-[#333] bg-[#202020] px-4 py-3 text-sm text-[#f5f5f5] outline-none focus:border-[#a79981]"
                  placeholder="Contoh: tambah kas tunai dari admin"
                />
              </label>

              <div className="flex justify-end gap-3 border-t border-[#333] pt-4">
                <button
                  type="button"
                  onClick={() => setIsKasModalOpen(false)}
                  className="rounded-md bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] transition hover:bg-[#404040]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={addKasMutation.isPending}
                  className="rounded-md bg-[#a79981] px-5 py-2 text-sm font-bold text-[#101010] transition hover:bg-[#b7aa94] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {addKasMutation.isPending ? "Menyimpan..." : "Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Metrics;
