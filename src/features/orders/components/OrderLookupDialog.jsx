import { useQuery } from "@tanstack/react-query";
import { getOrder } from "../api";
import OrderDetailsDialog from "./OrderDetailsDialog";

const errorMessage = (error) =>
  error?.response?.status === 404 ? "Nota tidak ditemukan." : error?.response?.data?.message || "Nota gagal dimuat.";

// Order Details of one order, loaded by its id (a nota clicked outside the
// Orders page). Only to look at: no Print, no catering payment.
const OrderLookupDialog = ({ orderId, onClose }) => {
  const orderQuery = useQuery({
    queryKey: ["order", orderId],
    queryFn: () => getOrder(orderId),
    retry: false,
  });
  const order = orderQuery.data?.data?.data;

  if (order) return <OrderDetailsDialog order={order} onClose={onClose} />;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Order Details"
        className="flex w-full max-w-sm items-center justify-between gap-3 rounded-lg bg-[#1f1f1f] p-4 text-sm text-[#f5f5f5] shadow-2xl"
      >
        {orderQuery.isError ? (
          <span role="alert" className="text-red-300">
            {errorMessage(orderQuery.error)}
          </span>
        ) : (
          <span className="text-[#ababab]">Memuat nota...</span>
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-[#2a2a2a] px-3 py-2 text-sm text-[#ababab] hover:text-white"
        >
          Close
        </button>
      </div>
    </div>
  );
};

export default OrderLookupDialog;
