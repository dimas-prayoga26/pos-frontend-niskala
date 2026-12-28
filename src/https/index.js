import { axiosWrapper } from "./axiosWrapper";

// API Endpoints

// Auth Endpoints
export const login = (data) => axiosWrapper.post("/api/user/login", data);
export const register = (data) => axiosWrapper.post("/api/user/register", data);
export const getUserData = () => axiosWrapper.get("/api/user");
export const getUsers = () => axiosWrapper.get("/api/user/all");
// Account management (admin): register makes an account.
export const updateUser = ({ userId, ...data }) => axiosWrapper.put(`/api/user/${userId}`, data);
export const deleteUser = (userId) => axiosWrapper.delete(`/api/user/${userId}`);
export const logout = () => axiosWrapper.post("/api/user/logout");

// Category Endpoints
export const addCategory = (data) => axiosWrapper.post("/api/category/", data);
export const getCategories = (params = {}) =>
  axiosWrapper.get("/api/category", { params });
export const updateCategory = ({ categoryId, ...categoryData }) =>
  axiosWrapper.put(`/api/category/${categoryId}`, categoryData);
export const updateCategoryPositions = (categoryIds) =>
  axiosWrapper.put("/api/category/positions", { categoryIds });
// Pengaturan → Best Seller: { Makanan: [ids], Minuman: [ids], Snack: [ids] }.
export const updateCategoryBestSellerGroups = (groups) =>
  axiosWrapper.put("/api/category/best-seller-groups", { groups });
// Pengaturan → Stiker: the categories whose menus get a cup sticker each.
export const updateStickerCategories = (categoryIds) =>
  axiosWrapper.put("/api/category/sticker-categories", { categoryIds });
export const deleteCategory = (categoryId) =>
  axiosWrapper.delete(`/api/category/${categoryId}`);

// Menu Item Endpoints
export const addMenuItem = (data) => axiosWrapper.post("/api/menu-item/", data);
export const uploadMenuImage = (data) =>
  axiosWrapper.post("/api/menu-item/upload-image", data, {
    headers: { "Content-Type": "multipart/form-data" },
  });
export const getMenuItems = (categoryIdOrParams) => {
  const params =
    categoryIdOrParams && typeof categoryIdOrParams === "object"
      ? categoryIdOrParams
      : { categoryId: categoryIdOrParams };

  return axiosWrapper.get("/api/menu-item", { params });
};
export const updateMenuItem = ({ menuItemId, ...menuItemData }) =>
  axiosWrapper.put(`/api/menu-item/${menuItemId}`, menuItemData);
// Menu → Promo card: on/off (Tersedia only) and Riwayat (who bought it).
export const setMenuItemAvailability = ({ menuItemId, isAvailable }) =>
  axiosWrapper.patch(`/api/menu-item/${menuItemId}/availability`, { isAvailable });
export const getMenuItemSales = ({ menuItemId, page = 1, perPage = 20 }) =>
  axiosWrapper.get(`/api/menu-item/${menuItemId}/sales`, { params: { page, perPage } });// Tambah ke banyak menu: { stockItemId, quantity, appliesTo: dine_in | take_away, menuItemIds }.
export const addMenuServiceLines = (data) => axiosWrapper.post("/api/menu-item/service-lines", data);
export const deleteMenuItem = (menuItemId) =>
  axiosWrapper.delete(`/api/menu-item/${menuItemId}`);

// Order Endpoints
export const addOrder = (data) => axiosWrapper.post("/api/order/", data);
export const createThermalPrintUrl = ({ orderId, payload }) =>
  axiosWrapper.post(`/api/order/${orderId}/thermal-print-url`, { payload });
export const getOrders = () => axiosWrapper.get("/api/order");
export const getOrder = (orderId) => axiosWrapper.get(`/api/order/${orderId}`);
// Stiker cup: the barista's printer printed the order's stickers.
export const markOrderStickersPrinted = (orderId) =>
  axiosWrapper.patch(`/api/order/${orderId}/stickers-printed`);
export const getOrderCustomerName = (phone) =>
  axiosWrapper.get("/api/order/customer-name", { params: { phone } });
export const getOrderCustomerSuggestions = (prefix, signal) =>
  axiosWrapper.get("/api/order/customer-suggestions", { params: { prefix }, signal });
// Rincian HPP of one sold item: its bahan, per portion and in total.
export const getOrderItemCosts = (itemId) => axiosWrapper.get(`/api/order/items/${itemId}/costs`);
export const deleteOrder = (orderId) =>
  axiosWrapper.delete(`/api/order/${orderId}`);
export const updateOrderStatus = ({ orderId, orderStatus }) =>
  axiosWrapper.put(`/api/order/${orderId}`, { orderStatus });
export const updateCateringPaymentStatus = ({ orderId, isPaid }) =>
  axiosWrapper.put(`/api/order/${orderId}/catering-payment`, { isPaid });
export const addCateringPayment = ({ orderId, amount }) =>
  axiosWrapper.patch(`/api/order/${orderId}/catering-payment/add`, { amount });
export const getOrderPlatforms = (params = {}) =>
  axiosWrapper.get("/api/order-platform", { params });
export const addOrderPlatform = (data) =>
  axiosWrapper.post("/api/order-platform", data);
export const updateOrderPlatform = ({ platformId, ...platformData }) =>
  axiosWrapper.put(`/api/order-platform/${platformId}`, platformData);
export const deleteOrderPlatform = (platformId) =>
  axiosWrapper.delete(`/api/order-platform/${platformId}`);

// Loyalty stamp (pos-backend forwards to the loyalty app). Rewards are
// redeemed with the order they go out in (addOrder), not on their own.
export const getLoyaltyCustomer = (phone) =>
  axiosWrapper.get(`/api/loyalty/customers/${encodeURIComponent(phone)}`);
// The QR on the back of a stamp card: whose it is and whether its reward can
// be handed over ({ status, ready, message, customer, reward }).
export const getLoyaltyVoucher = (code) =>
  axiosWrapper.get(`/api/loyalty/vouchers/${encodeURIComponent(String(code).trim())}`);
// Program Promo: the stamp card (on/off, rules, rewards).
// Changes are admin only, and but for a reward's menu (promoMenuItemId) the
// HQ outlet's only (can_manage); each answers with the whole program.
// patch: any of { active, stamps_per_card, min_order_total,
// max_stamps_per_day, card_valid_months }.
export const getLoyaltyProgram = () => axiosWrapper.get("/api/loyalty/program");
export const updateLoyaltyProgram = (patch) => axiosWrapper.put("/api/loyalty/program", patch);
// reward: { stamps, label, short?, kind? } (kind: one of program.reward_kinds).
export const addLoyaltyReward = (reward) => axiosWrapper.post("/api/loyalty/rewards", reward);
export const updateLoyaltyReward = ({ id, ...patch }) => axiosWrapper.put(`/api/loyalty/rewards/${id}`, patch);
// Only a reward never handed over (deletable).
export const deleteLoyaltyReward = (id) => axiosWrapper.delete(`/api/loyalty/rewards/${id}`);
// Stamp Card → Riwayat, newest first (admin): the stamps given and the
// rewards handed over.
export const getLoyaltyStamps = ({ page = 1, perPage = 20, q = "" } = {}) =>
  axiosWrapper.get("/api/loyalty/stamps", { params: { page, perPage, ...(q ? { q } : {}) } });
export const getLoyaltyRedemptions = ({ page = 1, perPage = 20, q = "" } = {}) =>
  axiosWrapper.get("/api/loyalty/redemptions", { params: { page, perPage, ...(q ? { q } : {}) } });
// The members, most stamps first, with all the stamps each has earned.
export const getLoyaltyMembers = ({ page = 1, perPage = 20, q = "" } = {}, signal) =>
  axiosWrapper.get("/api/loyalty/members", { params: { page, perPage, ...(q ? { q } : {}) }, signal });
// Member Stamp Card → Reset PIN (admin): the PIN goes back to the last 4
// digits of the member's number.
export const resetLoyaltyMemberPin = (memberId) =>
  axiosWrapper.post(`/api/loyalty/members/${memberId}/reset-pin`);
// Pengaturan → API (API Management, admin): the outside services and their
// keys. status ({ loyalty }) is read by every user to show or hide loyalty.
export const getIntegrationStatus = () => axiosWrapper.get("/api/integrations/status");
export const getIntegrations = () => axiosWrapper.get("/api/integrations");
export const updateIntegration = ({ code, ...data }) => axiosWrapper.put(`/api/integrations/${code}`, data);
export const testIntegration = ({ code, ...data }) => axiosWrapper.post(`/api/integrations/${code}/test`, data);

// Recap Endpoints
export const getRecapMeta = (params = {}) =>
  axiosWrapper.get("/api/recap/meta", { params });
export const getRecaps = (periodType) => axiosWrapper.get(`/api/recap/${periodType}`);
export const addRecap = ({ periodType, data }) =>
  axiosWrapper.post(`/api/recap/${periodType}`, data);
export const addDailyCash = ({ recapId, ...data }) =>
  axiosWrapper.patch(`/api/recap/daily/${recapId}/cash`, data);

// Stock Item Endpoints
export const getShoppingSuppliers = () => axiosWrapper.get("/api/shopping/suppliers");
// Merk of purchase lines (bahan baku and lainnya); new ones come with the nota.
export const getMerks = () => axiosWrapper.get("/api/shopping/merks");
export const addSupplier = (data) => axiosWrapper.post("/api/shopping/suppliers", data);
export const updateSupplier = ({ id, ...data }) => axiosWrapper.put(`/api/shopping/suppliers/${id}`, data);
// Refused (409) while a nota uses the suplier.
export const deleteSupplier = (id) => axiosWrapper.delete(`/api/shopping/suppliers/${id}`);
export const getPurchases = (params) => axiosWrapper.get("/api/shopping/purchases", { params });
// Summary cards of the Belanja page (?from=&to=).
export const getShoppingSummary = (params) => axiosWrapper.get("/api/shopping/summary", { params });
// History of Belanja (admins): every purchase line made, changed or deleted.
// params: page (10 a page), action (create, edit, delete), search.
export const getShoppingActivityLogs = (params) =>
  axiosWrapper.get("/api/shopping/activity-logs", { params });
// The "Per Nota" history: posted nota with all their lines.
export const getPurchaseNotas = (params) => axiosWrapper.get("/api/shopping/purchases/notas", { params });
// Semua: posted nota of both kinds, one struk per belanja ({ struks, total, totalSpending }).
export const getBelanjaNotas = (params) => axiosWrapper.get("/api/shopping/belanja-notas", { params });
// Aksi of a posted nota (admins). kind: raw or supply; the data only what
// changed (date, suplierId or suplierName, paymentSourceId, note, and
// categories: [{ id: a line of barang Lainnya, category }]).
export const updatePostedNota = ({ kind, id, ...data }) =>
  axiosWrapper.patch(`/api/shopping/belanja-notas/${kind}/${id}`, data);
// wholeStruk: the other nota of its struk goes too.
export const deletePostedNota = ({ kind, id, wholeStruk = false }) =>
  axiosWrapper.delete(`/api/shopping/belanja-notas/${kind}/${id}`, { params: wholeStruk ? { struk: 1 } : {} });
export const savePurchase = (data) => axiosWrapper.post("/api/shopping/purchases", data);
// Draft nota, waiting to be posted.
export const getPurchaseDrafts = () => axiosWrapper.get("/api/shopping/purchases/drafts");
export const updatePurchaseDraft = ({ id, ...data }) => axiosWrapper.put(`/api/shopping/purchases/${id}`, data);
export const deletePurchaseDraft = (id) => axiosWrapper.delete(`/api/shopping/purchases/${id}`);
export const updatePurchaseItem = ({ id, ...data }) =>
  axiosWrapper.put(`/api/shopping/purchase-items/${id}`, data);
export const deletePurchaseItem = (id) =>
  axiosWrapper.delete(`/api/shopping/purchase-items/${id}`);
// Bukti nota: photos of a purchase's paper receipt.
export const uploadPurchaseAttachments = ({ purchaseId, files }) => {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file, file.name));
  return axiosWrapper.post(`/api/shopping/purchases/${purchaseId}/attachments`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};
export const deletePurchaseAttachment = (attachmentId) =>
  axiosWrapper.delete(`/api/shopping/purchase-attachments/${attachmentId}`);
// Belanja perlengkapan (peralatan, operasional, promosi): the same nota form.
export const getSupplyPurchases = (params) =>
  axiosWrapper.get("/api/shopping/supply-purchases", { params });
export const getSupplyPurchaseNotas = (params) =>
  axiosWrapper.get("/api/shopping/supply-purchases/notas", { params });
export const saveSupplyPurchase = (data) => axiosWrapper.post("/api/shopping/supply-purchases", data);
export const getSupplyPurchaseDrafts = () => axiosWrapper.get("/api/shopping/supply-purchases/drafts");
export const updateSupplyPurchaseDraft = ({ id, ...data }) =>
  axiosWrapper.put(`/api/shopping/supply-purchases/${id}`, data);
export const deleteSupplyPurchaseDraft = (id) => axiosWrapper.delete(`/api/shopping/supply-purchases/${id}`);
export const updateSupplyPurchaseItem = ({ id, ...data }) =>
  axiosWrapper.put(`/api/shopping/supply-purchase-items/${id}`, data);
export const deleteSupplyPurchaseItem = (id) =>
  axiosWrapper.delete(`/api/shopping/supply-purchase-items/${id}`);
export const uploadSupplyPurchaseAttachments = ({ purchaseId, files }) => {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file, file.name));
  return axiosWrapper.post(`/api/shopping/supply-purchases/${purchaseId}/attachments`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
};
export const deleteSupplyPurchaseAttachment = (attachmentId) =>
  axiosWrapper.delete(`/api/shopping/supply-purchase-attachments/${attachmentId}`);
// Sumber pembayaran and their saldo (admin only).
export const getPaymentSources = (params = {}) =>
  axiosWrapper.get("/api/payment-source", { params });
export const addPaymentSource = (data) => axiosWrapper.post("/api/payment-source", data);
// Belanja paid from each source since `from` (YYYY-MM-DD): Dana Keluar (admin only).
export const getPaymentSourceSpending = (from) =>
  axiosWrapper.get("/api/payment-source/spending", { params: { from } });
// Gap Rekening (admin only): pemasukan, pengeluaran and gap per source and
// month; and what was really received ({ income: { key: amount } }) and left
// (balance) in one month, null empties a figure.
export const getPaymentSourceGap = () => axiosWrapper.get("/api/payment-source/gap");
export const updatePaymentSourceActuals = ({ id, month, ...data }) =>
  axiosWrapper.put(`/api/payment-source/${id}/gap/${month}`, data);
// Cocokkan dengan AI: reads the Google Sheet; the gap report says how far
// it is. The reasons of a month (YYYY-MM) say why it is not what the sheet says.
export const startPaymentSourceMatch = () => axiosWrapper.post("/api/payment-source/gap/match");
export const getPaymentSourceGapReasons = (month) =>
  axiosWrapper.get(`/api/payment-source/gap/reasons/${month}`);
// What the uang keluar of a year (YYYY) went to, with links to the sheet.
export const getPaymentSourceGapSpending = (year) =>
  axiosWrapper.get(`/api/payment-source/gap/spending/${year}`);
export const updatePaymentSource = ({ id, ...data }) =>
  axiosWrapper.put(`/api/payment-source/${id}`, data);
export const getPaymentSourceMutations = ({ id, page = 1 }) =>
  axiosWrapper.get(`/api/payment-source/${id}/mutations`, { params: { page } });
export const addPaymentSourceMutation = ({ id, ...data }) =>
  axiosWrapper.post(`/api/payment-source/${id}/mutations`, data);
export const addStockItem = (data) => axiosWrapper.post("/api/stock-item/", data);
export const getStockItems = () => axiosWrapper.get("/api/stock-item");
// Per bahan baku, the menus and bahan olahan whose recipe uses it.
export const getStockItemUsage = () => axiosWrapper.get("/api/stock-item/usage");
// Terakhir Dipakai: per bahan baku, its last day of use and what it used then.
export const getStockLastUsed = () => axiosWrapper.get("/api/stock-item/usage/last");
// Riwayat Pakai: a bahan baku's last 5 days of use with the stock left each day.
export const getStockUsageHistory = (stockItemId) => axiosWrapper.get(`/api/stock-item/${stockItemId}/usage-history`);
export const updateStockItem = ({ stockItemId, ...stockItemData }) =>
  axiosWrapper.put(`/api/stock-item/${stockItemId}`, stockItemData);
export const updateStockCogs = ({ stockItemId, ...data }) =>
  axiosWrapper.patch(`/api/stock-item/${stockItemId}/cogs`, data);
// Konversi Satuan: 1 old unit = factor new units (1 galon = 19000 ml).
export const updateStockUnit = ({ stockItemId, unit, factor }) =>
  axiosWrapper.patch(`/api/stock-item/${stockItemId}/unit`, { unit, factor });
export const deleteStockItem = (stockItemId) =>
  axiosWrapper.delete(`/api/stock-item/${stockItemId}`);
// Bahan olahan (stock_semi_items) and their cooking ("Catat Masak").
export const getSemiItems = () => axiosWrapper.get("/api/stock-item/semi");
// Per bahan olahan, the menus using it and those offering it as a pengganti.
export const getSemiItemUsage = () => axiosWrapper.get("/api/stock-item/semi/usage");
export const addSemiItem = (data) => axiosWrapper.post("/api/stock-item/semi", data);
export const updateSemiItem = ({ semiItemId, ...data }) =>
  axiosWrapper.put(`/api/stock-item/semi/${semiItemId}`, data);
export const deleteSemiItem = (semiItemId) =>
  axiosWrapper.delete(`/api/stock-item/semi/${semiItemId}`);
export const getSemiProductions = (semiItemId) =>
  axiosWrapper.get(`/api/stock-item/semi/${semiItemId}/productions`);
export const recordSemiProduction = ({ semiItemId, ...data }) =>
  axiosWrapper.post(`/api/stock-item/semi/${semiItemId}/productions`, data);
export const saveSemiStandard = ({ semiItemId, ...data }) =>
  axiosWrapper.put(`/api/stock-item/semi/${semiItemId}/standard`, data);
export const deleteSemiProduction = (productionId) =>
  axiosWrapper.delete(`/api/stock-item/semi/productions/${productionId}`);
// Buang (Modul 3): bahan baku or bahan olahan thrown away, sent as
// multipart with their bukti foto.
const postWaste = (url, { quantity, reason, note, files = [] }) => {
  const formData = new FormData();
  formData.append("quantity", String(quantity));
  formData.append("reason", reason);
  formData.append("note", note || "");
  files.forEach((file) => formData.append("files", file, file.name));
  return axiosWrapper.post(url, formData, { headers: { "Content-Type": "multipart/form-data" } });
};
// Riwayat Kerugian: write-offs of both kinds, each with kind and itemId.
export const getStockWastes = (params = {}) =>
  axiosWrapper.get("/api/stock-item/wastes", { params });
export const recordStockWaste = ({ stockItemId, ...data }) =>
  postWaste(`/api/stock-item/${stockItemId}/wastes`, data);
export const deleteStockWaste = (wasteId) =>
  axiosWrapper.delete(`/api/stock-item/wastes/${wasteId}`);
export const getSemiWastes = (params = {}) =>
  axiosWrapper.get("/api/stock-item/semi/wastes", { params });
export const recordSemiWaste = ({ semiItemId, ...data }) =>
  postWaste(`/api/stock-item/semi/${semiItemId}/wastes`, data);
export const deleteSemiWaste = (wasteId) =>
  axiosWrapper.delete(`/api/stock-item/semi/wastes/${wasteId}`);
// Stock Opname (Penyesuaian Stok): physical counts of one kind ({ kind,
// counts: [{ itemId, actualStock }], note }), their riwayat (Selisih Opname)
// and the undo of the latest count of an item.
export const getStockOpnames = (params = {}) =>
  axiosWrapper.get("/api/stock-item/opnames", { params });
export const recordStockOpname = (data) => axiosWrapper.post("/api/stock-item/opnames", data);
export const deleteStockOpname = ({ kind, id }) =>
  axiosWrapper.delete(`/api/stock-item/opnames/${kind}/${id}`);
// Perlengkapan (stock_supply_items): peralatan, operasional, promosi.
export const getSupplyItems = () => axiosWrapper.get("/api/stock-item/supply");
export const addSupplyItem = (data) => axiosWrapper.post("/api/stock-item/supply", data);
