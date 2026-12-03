import { useEffect, useMemo, useState } from "react";
import { costDisplay, currency } from "../../utils/format";
import {
  RECIPE_USE_FILTERS,
  STOCK_PAGE_SIZE,
  STOCK_STATUS_CLASS_NAMES,
  filterByRecipeUse,
  filterStockItems,
  isRecipeIngredient,
} from "../../utils/stockItems";

const pagerButtonClass =
  "rounded-lg bg-[#262626] px-3 py-2 font-semibold text-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-40";

// Ya/Tidak; a switch for admins.
const RecipeUseCell = ({ item, onToggle, isPending }) => {
  const isOn = isRecipeIngredient(item);
  const label = isOn ? "Ya" : "Tidak";

  if (!onToggle) {
    return <span className={`font-semibold ${isOn ? "text-green-400" : "text-[#ababab]"}`}>{label}</span>;
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={`Bahan Resep ${item.name}`}
      disabled={isPending}
      onClick={() => onToggle(item, !isOn)}
      className={`inline-flex min-w-[72px] items-center justify-center rounded-lg px-2 py-1 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60 ${
        isOn ? "bg-[#2e4a40] text-green-400 hover:bg-[#365a4d]" : "bg-[#333] text-[#ababab] hover:bg-[#3d3d3d]"
      }`}
    >
      {label}
    </button>
  );
};

// "Bahan Baku" tab: searchable, paged stock list. The page resets whenever
// the tab is reopened or the search changes. "Ubah" only shows when
// onEditCogs is given. Admins switch "Bahan Resep" (offered in the recipe
// editors) per bahan. Staff adjust a bahan with Penyesuaian Stok (Buang or
// Stock Opname; not those with Bebas Stok); Riwayat Kerugian opens the
// write-offs and Riwayat Opname the counts. Tambah Bahan (onAdd, admins) adds
// a bahan without stock; Edit (onEdit, admins) changes its details.
const StockItemsPanel = ({
  stockItems,
  searchQuery,
  onSearchChange,
  isAdmin,
  onEditCogs,
  onDelete,
  onToggleRecipeUse,
  recipeUsePendingId,
  onWaste,
  onShowWastes,
  onShowOpnames,
  onAdd,
  onEdit,
}) => {
  const [currentPage, setCurrentPage] = useState(1);
  const [recipeUse, setRecipeUse] = useState("all");
  const filteredItems = useMemo(
    () => filterByRecipeUse(filterStockItems(stockItems, searchQuery), recipeUse),
    [stockItems, searchQuery, recipeUse]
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
              <th className="p-3 text-center">Satuan</th>
              <th className="p-3 text-center">Stok</th>
              <th className="p-3 text-right">Nilai Asset</th>
              <th className="p-3 text-right">COGS Sekarang</th>
              <th className="p-3 text-center">Minimum</th>
              <th className="p-3 text-center">Status</th>
              <th className="p-3 text-center">Bahan Resep</th>
              <th className="p-3 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {paginatedItems.map((item) => (
              <tr key={item.id || item._id} className="border-b border-gray-600 hover:bg-[#333]">
                <td className="p-4">
                  <p className="font-semibold">{item.name}</p>
                  {item.supplier && (
                    <p className="mt-1 text-xs font-medium text-[#ababab]">{item.supplier}</p>
                  )}
                </td>
                <td className="p-4">{item.category || "-"}</td>
                <td className="p-4 text-center">{item.unit || "-"}</td>
                <td className="p-4">
                  <span className="block text-center font-semibold">
                    {item.isUnlimited ? "Bebas Stok" : item.stock}
                  </span>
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
                <td className="p-4 text-center">{item.isUnlimited ? "-" : item.minimumStock}</td>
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
                  <RecipeUseCell
                    item={item}
                    onToggle={isAdmin ? onToggleRecipeUse : undefined}
                    isPending={String(recipeUsePendingId) === String(item.id || item._id)}
                  />
                </td>
                <td className="p-4">
                  {/* Penyesuaian Stok on top, the admin's Edit / Hapus under it. */}
                  <div className="flex flex-col items-center gap-2 text-sm font-semibold">
                    {!item.isUnlimited && (
                      <button
                        type="button"
                        onClick={() => onWaste(item)}
                        title="Buang atau stock opname"
                        className="whitespace-nowrap rounded-md border border-red-400/60 px-3 py-1 text-red-400 hover:bg-red-400/10"
                      >
                        Penyesuaian Stok
                      </button>
                    )}
                    {isAdmin && (
                      <div className="flex items-center justify-center gap-4">
                        {onEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(item)}
                            className="text-[#d6c7ae] hover:text-[#f5f5f5]"
                          >
                            Edit
                          </button>
                        )}
                        {onEditCogs && (
                          <button
                            type="button"
                            onClick={() => onEditCogs(item)}
                            className="text-[#d6c7ae] hover:text-[#f5f5f5]"
                          >
                            Ubah
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(item)}
                          className="text-red-400 hover:text-red-300"
                        >
                          Hapus
                        </button>
                      </div>
                    )}
                  </div>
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
