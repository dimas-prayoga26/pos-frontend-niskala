import { useEffect, useMemo, useState } from "react";
import ActionMenu from "../../../../shared/ui/ActionMenu";
import InfoTip from "../../../../shared/ui/InfoTip";
import { formatDayMonth } from "../../../../shared/lib/dates";
import { costDisplay, currency, quantityDisplay } from "../../utils/format";
import {
  RECIPE_USE_FILTERS,
  STOCK_PAGE_SIZE,
  STOCK_STATUS_CLASS_NAMES,
  filterByRecipeUse,
  filterStockItems,
  getMerkNamesByStockItem,
  isRecipeIngredient,
} from "../../utils/stockItems";

// More names than this go in two columns, in a wider tooltip.
const LONG_LIST = 8;

const UsageList = ({ title, names }) => (
  <div className="mt-1 first:mt-0">
    <p className="text-[#ababab]">
      {title} ({names.length})
    </p>
    <ul className={`mt-1 list-disc pl-4 ${names.length > LONG_LIST ? "columns-2 gap-x-6" : ""}`}>
      {names.map((name) => (
        <li key={name}>{name}</li>
      ))}
    </ul>
  </div>
);

// The ⓘ by a bahan's name: the menus and bahan olahan whose recipe uses it
// (usage is undefined while the list loads).
const UsageInfo = ({ name, usage, isLoading }) => {
  const menus = usage?.menus || [];
  const semiItems = usage?.semiItems || [];
  const isLong = Math.max(menus.length, semiItems.length) > LONG_LIST;

  return (
    <InfoTip label={name} width={isLong ? 384 : 256}>
      {isLoading ? "Memuat..." : !menus.length && !semiItems.length && "Belum dipakai di menu."}
      {menus.length > 0 && <UsageList title="Dipakai di menu" names={menus} />}
      {semiItems.length > 0 && <UsageList title="Dipakai di bahan olahan" names={semiItems} />}
    </InfoTip>
  );
};

const pagerButtonClass =
  "rounded-lg bg-[#262626] px-3 py-2 font-semibold text-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40";

// "Bahan Baku" tab: searchable, paged stock list. The page resets whenever
// the tab is reopened or the search changes. Under each name: its merk (its
// own, then the ones it was bought in; merks from GET /api/shopping/merks).
// Its ⓘ lists the menus and bahan olahan using it (usage, GET
// /api/stock-item/usage). Terakhir Dipakai is its last day of use by sales or
// Catat Masak (lastUsed, GET /api/stock-item/usage/last); that date and the
// "⋮" Riwayat Pakai (onShowUsage) open its last 5 days of use. A row's actions
// sit behind its "⋮": staff adjust a bahan with Penyesuaian Stok (Buang or
// Stock Opname; not those with Bebas Stok); admins Edit it (Bahan Resep is set there) or
// Hapus it; "Ubah" only shows when onEditCogs is given. Riwayat Kerugian opens
// the write-offs and Riwayat Opname the counts. Tambah Bahan (onAdd, admins)
// adds a bahan without stock.
const StockItemsPanel = ({
  stockItems,
  merks,
  usage,
  lastUsed,
  searchQuery,
  onSearchChange,
  isAdmin,
  onEditCogs,
  onDelete,
  onWaste,
  onShowWastes,
  onShowOpnames,
  onShowUsage,
  onAdd,
  onEdit,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [recipeUse, setRecipeUse] = useState("all");
  const itemsWithMerk = useMemo(() => {
    const merkNames = getMerkNamesByStockItem(merks, stockItems);
    return stockItems.map((item) => ({ ...item, merk: merkNames.get(String(item.id || item._id)) || "" }));
  }, [stockItems, merks]);
  const usageById = useMemo(
    () => new Map((usage || []).map((entry) => [String(entry.stockItemId), entry])),
    [usage]
  );
  const lastUsedById = useMemo(
    () => new Map((lastUsed || []).map((entry) => [String(entry.stockItemId), entry.date])),
    [lastUsed]
  );
  const filteredItems = useMemo(
    () => filterByRecipeUse(filterStockItems(itemsWithMerk, searchQuery), recipeUse),
    [itemsWithMerk, searchQuery, recipeUse]
  );
  const totalPages = Math.max(Math.ceil(filteredItems.length / STOCK_PAGE_SIZE), 1);
  const paginatedItems = useMemo(() => {
    const startIndex = (currentPage - 1) * STOCK_PAGE_SIZE;
    return filteredItems.slice(startIndex, startIndex + STOCK_PAGE_SIZE);
  }, [currentPage, filteredItems]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, recipeUse]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  return (
    <div className="rounded-lg bg-[#1f1f1f] p-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-[#f5f5f5]">Bahan Baku</h3>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <input
            value={searchQuery}
            onChange={(event) => onSearchChange(event.target.value)}
            type="search"
            placeholder="Search stock"
            className="min-w-0 rounded-lg bg-[#262626] px-4 py-2 text-sm text-[#f5f5f5] outline-none placeholder:text-[#777]"
          />
          <button
            type="button"
            onClick={onShowWastes}
            className="shrink-0 rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3a3a3a]"
          >
            Riwayat Kerugian
          </button>
          <button
            type="button"
            onClick={onShowOpnames}
            className="shrink-0 rounded-lg bg-[#333] px-4 py-2 text-sm font-bold text-[#f5f5f5] hover:bg-[#3a3a3a]"
          >
            Riwayat Opname
          </button>
          {onAdd && (
            <button
              type="button"
              onClick={onAdd}
              className="shrink-0 rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010]"
            >
              Tambah Bahan
            </button>
          )}
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Filter Bahan Resep">
        {RECIPE_USE_FILTERS.map((filter) => (
          <button
            key={filter.key}
            type="button"
            onClick={() => setRecipeUse(filter.key)}
            aria-pressed={recipeUse === filter.key}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              recipeUse === filter.key
                ? "bg-[#a79981] text-[#101010]"
                : "bg-[#262626] text-[#ababab] hover:bg-[#2f2f2f] hover:text-[#f5f5f5]"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[#f5f5f5]">
          <thead className="bg-[#333] text-[#ababab]">
            <tr>
              <th className="p-3">Bahan</th>
              <th className="p-3">Kategori</th>
              <th className="p-3 text-center">Stok</th>
              <th className="p-3 text-center">Satuan</th>
              <th className="p-3 text-center">Terakhir Dipakai</th>
              <th className="p-3 text-right">Nilai Asset</th>
              <th className="p-3 text-right">COGS Sekarang</th>
              <th className="p-3 text-center">Minimum</th>
              <th className="p-3 text-center">Status</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {paginatedItems.map((item) => (
              <tr key={item.id || item._id} className="border-b border-gray-600 hover:bg-[#333]">
                <td className="p-4">
                  <div className="flex items-center gap-1.5">
                    <p className="font-semibold">{item.name}</p>
                    <UsageInfo
                      name={item.name}
                      usage={usageById.get(String(item.id || item._id))}
                      isLoading={!usage}
                    />
                  </div>
                  {item.merk && <p className="mt-1 text-xs font-medium text-[#ababab]">{item.merk}</p>}
                </td>
                <td className="p-4">{item.category || "-"}</td>
                <td className="p-4">
                  <span className="block text-center font-semibold">
                    {item.isUnlimited ? "Bebas Stok" : quantityDisplay(item.stock)}
                  </span>
                </td>
                <td className="p-4 text-center">{item.unit || "-"}</td>
                <td className="p-4 text-center">
                  {lastUsedById.has(String(item.id || item._id)) ? (
                    <button
                      type="button"
                      onClick={() => onShowUsage(item)}
                      aria-label={`Riwayat pakai ${item.name}`}
                      className="whitespace-nowrap font-semibold underline-offset-4 hover:underline"
                    >
                      {formatDayMonth(lastUsedById.get(String(item.id || item._id)))}
                    </button>
                  ) : (
                    <span className="text-[#ababab]">-</span>
                  )}
                </td>
                <td className="p-4 text-right">
                  <span className="whitespace-nowrap font-semibold">
                    {item.isUnlimited ? "-" : currency(item.stockValue)}
                  </span>
                </td>
                <td className="p-4 text-right">
                  {/* Not a Bahan Resep: never in an HPP, so no COGS. */}
                  {isRecipeIngredient(item) ? (
                    <span className="whitespace-nowrap font-semibold text-[#f6d365]">
                      {costDisplay(item.averageCost, item.unit)}
                    </span>
                  ) : (
                    <span className="text-[#ababab]" title="Bukan Bahan Resep">
                      -
                    </span>
                  )}
                </td>
                <td className="p-4 text-center">{item.isUnlimited ? "-" : quantityDisplay(item.minimumStock)}</td>
                <td className="p-4 text-center">
                  <span
                    className={`inline-flex min-w-[110px] items-center justify-center rounded-lg px-2 py-1 text-sm font-semibold ${
                      STOCK_STATUS_CLASS_NAMES[item.status] || "bg-[#2e4a40] text-green-400"
                    }`}
                  >
                    {item.status}
                  </span>
                </td>
                <td className="p-4 text-center">
                  <ActionMenu
                    label={`Aksi ${item.name}`}
                    items={[
                      !item.isUnlimited && { label: "Penyesuaian Stok", onClick: () => onWaste(item) },
                      { label: "Riwayat Pakai", onClick: () => onShowUsage(item) },
                      isAdmin && onEdit && { label: "Edit", onClick: () => onEdit(item) },
                      isAdmin && onEditCogs && { label: "Ubah", onClick: () => onEditCogs(item) },
                      isAdmin && { label: "Hapus", onClick: () => onDelete(item), danger: true },
                    ].filter(Boolean)}
                  />
                </td>
              </tr>
            ))}
            {filteredItems.length === 0 && (
              <tr>
                <td className="p-4 text-center text-[#ababab]" colSpan={10}>
                  No stock data found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-col gap-3 text-sm text-[#ababab] sm:flex-row sm:items-center sm:justify-between">
        <p>
          Showing {filteredItems.length === 0 ? 0 : (currentPage - 1) * STOCK_PAGE_SIZE + 1}
          {" - "}
          {Math.min(currentPage * STOCK_PAGE_SIZE, filteredItems.length)} of {filteredItems.length}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCurrentPage((page) => Math.max(page - 1, 1))}
            disabled={currentPage === 1}
            className={pagerButtonClass}
          >
            Prev
          </button>
          <span className="px-2 font-semibold text-[#f5f5f5]">
            {currentPage} / {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setCurrentPage((page) => Math.min(page + 1, totalPages))}
            disabled={currentPage === totalPages}
            className={pagerButtonClass}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default StockItemsPanel;
