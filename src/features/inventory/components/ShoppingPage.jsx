import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FiArrowLeft } from "react-icons/fi";
import { useSelector } from "react-redux";
import { getStockItems, getSupplyItems } from "../api";
import ShoppingManagement from "./ShoppingManagement";

const NO_ITEMS = [];

// Dashboard "Pengeluaran" menu (was "Belanja"): the transactions that bring goods in and take
// saldo out (belanja bahan baku and perlengkapan, draft nota, history). What
// is on hand lives in the "Stok" menu. restockItems: bahan baku to buy, the
// form opens with them (from a Catat Masak short of stock). nota: opened with
// its detail, from Gap Rekening, where onBackToGap goes back to.
const ShoppingPage = ({ restockItems, nota, onBackToGap }) => {
  const userRole = useSelector((state) => state.user.role);
  const isAdmin = userRole?.toLowerCase() === "admin";
  const { data: stockItemsRes } = useQuery({
    queryKey: ["stock-items"],
    queryFn: getStockItems,
    placeholderData: keepPreviousData,
  });
  const { data: supplyItemsRes } = useQuery({
    queryKey: ["supply-items"],
    queryFn: getSupplyItems,
    placeholderData: keepPreviousData,
  });

  return (
    <div className="container mx-auto rounded-lg bg-[#262626] p-4">
      {onBackToGap && (
        <button
          type="button"
          onClick={onBackToGap}
          className="mb-2 flex items-center gap-2 rounded-lg py-2 pr-3 text-sm font-semibold text-[#d6c7ae] hover:text-[#f5f5f5]"
        >
          <FiArrowLeft aria-hidden="true" /> Kembali ke Gap Rekening
        </button>
      )}
      <div className="mb-4">
        <h2 className="text-xl font-semibold text-[#f5f5f5]">Pengeluaran</h2>
        <p className="mt-1 text-sm text-[#ababab]">
          Barang masuk dan uang keluar: belanja bahan baku dan lainnya, draft nota, dan riwayatnya.
        </p>
      </div>
      <ShoppingManagement
        stockItems={stockItemsRes?.data?.data || NO_ITEMS}
        supplyItems={supplyItemsRes?.data?.data || NO_ITEMS}
        isAdmin={isAdmin}
        restockItems={restockItems}
        nota={nota}
      />
    </div>
  );
};

export default ShoppingPage;
