import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { MdLabelOutline, MdPrint } from "react-icons/md";
import BackButton from "../../../shared/ui/BackButton";
import BottomNav from "../../../shared/ui/BottomNav";
import { formatJakartaTime, getJakartaDateKey, parseAppDate } from "../../../shared/lib/dates";
import { getOrders } from "../../../https";
import { getDisplayOrderCode } from "../../orders/utils/orderMetrics";
import { useOrderStickerPrinter } from "../hooks/useOrderStickerPrinter";
import { getStickerServiceLabel, stickersSummary } from "../utils/orderStickers";
import { STICKER_SIZES, buildStickerPrintHtml, getStickerSize } from "../utils/stickerPrintHtml";
import { printStickers } from "../utils/printStickers";
import { isAndroidDevice } from "../../../utils/printReceipt";
import { readAutoPrintSince, readStickerSize, saveAutoPrintSince, saveStickerSize } from "../utils/stationSettings";

// While Cetak otomatis is on, orders are also refetched this often in case a
// realtime event is missed.
const AUTO_REFETCH_MS = 60000;

const SAMPLE_STICKERS = [
  { key: "tes-1", customerName: "Tes Cetak", serviceLabel: "Take Away", orderNumber: "#0000", dateText: "", menuName: "Es Kopi Susu", variant: "Ice", note: "less sugar", number: 1, total: 2 },
  { key: "tes-2", customerName: "Tes Cetak", serviceLabel: "Take Away", orderNumber: "#0000", dateText: "", menuName: "Es Kopi Susu", variant: "Ice", note: "", number: 2, total: 2 },
];

const createdAtOf = (order) => parseAppDate(order.createdAt || order.orderDate);

// Stiker: the page left open on the device at the barista's label printer.
// It lists today's orders that have stickers and, with Cetak otomatis on,
// prints each new one as it comes in (the cashier's device keeps printing
// the receipt). Any order can be printed again.
export default function StickerStationPage() {
  const [size, setSize] = useState(readStickerSize);
  const [autoSince, setAutoSince] = useState(readAutoPrintSince);
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [failedOrderIds, setFailedOrderIds] = useState(() => new Set());
  // Orders this visit has already tried to print by itself.
  const autoHandled = useRef(new Set());
  // Chrome on Android opens Thermer, or prints, only right after a tap.
  const [canAutoPrint] = useState(() => !isAndroidDevice());
  const { stickersOf, printOrder, isReady, isError: isMenuError } = useOrderStickerPrinter();

  useEffect(() => {
    document.title = "POS | Stiker";
  }, []);

  const ordersQuery = useQuery({
    queryKey: ["orders"],
    queryFn: getOrders,
    placeholderData: keepPreviousData,
    refetchInterval: autoSince ? AUTO_REFETCH_MS : false,
  });

  const todayKey = getJakartaDateKey();
  const orders = useMemo(() => ordersQuery.data?.data?.data || [], [ordersQuery.data]);
  const rows = useMemo(() => {
    return orders
      .filter((order) => getJakartaDateKey(createdAtOf(order)) === todayKey)
      .map((order) => ({ order, stickers: stickersOf(order) }))
      .filter((row) => row.stickers.length)
      .sort((a, b) => createdAtOf(b.order) - createdAtOf(a.order));
  }, [orders, stickersOf, todayKey]);

  const runPrint = useCallback(
    async (row) => {
      const orderId = row.order.id;
      setBusyOrderId(orderId);
      try {
        const { printed, error } = await printOrder(row.order, { size, stickers: row.stickers });
        setFailedOrderIds((previous) => {
          const next = new Set(previous);
          if (printed) next.delete(orderId);
          else next.add(orderId);
          return next;
        });
        if (!printed) {
          enqueueSnackbar(error || `Stiker ${getDisplayOrderCode(row.order)} gagal dicetak.`, { variant: "error" });
        }
      } catch (error) {
        enqueueSnackbar(error?.response?.data?.message || "Stiker tercetak, tapi statusnya gagal disimpan.", {
          variant: "warning",
        });
      } finally {
        setBusyOrderId(null);
      }
    },
    [printOrder, size]
  );

  // Cetak otomatis: the oldest order made since it was turned on and not
  // printed yet, one at a time.
  useEffect(() => {
    if (!canAutoPrint || !autoSince || busyOrderId || !isReady) return;
    const since = new Date(autoSince);
    const next = [...rows]
      .reverse()
      .find(
        ({ order }) =>
          !order.stickersPrintedAt && !autoHandled.current.has(order.id) && createdAtOf(order) >= since
      );
    if (!next) return;
    autoHandled.current.add(next.order.id);
    runPrint(next);
  }, [autoSince, busyOrderId, canAutoPrint, isReady, rows, runPrint]);

  const toggleAuto = () => {
    const next = autoSince ? "" : new Date().toISOString();
    saveAutoPrintSince(next);
    setAutoSince(next);
  };

  const changeSize = (id) => {
    saveStickerSize(id);
    setSize(getStickerSize(id));
  };

  // Thermer's print link needs a saved order: any one will do.
  const printSample = async () => {
    try {
      if (!(await printStickers(SAMPLE_STICKERS, { size, orderId: orders[0]?.id }))) {
        enqueueSnackbar("Tes cetak gagal.", { variant: "error" });
      }
    } catch (error) {
      enqueueSnackbar(error?.response?.data?.message || error?.message || "Tes cetak gagal.", { variant: "error" });
    }
  };

  const selectedRow = rows.find((row) => row.order.id === selectedOrderId) || rows[0];
  const previewHtml = useMemo(
    () => buildStickerPrintHtml(selectedRow?.stickers || SAMPLE_STICKERS, { size, preview: true }),
    [selectedRow, size]
  );
  const waitingCount = rows.filter(({ order }) => !order.stickersPrintedAt).length;

  return (
    <section className="min-h-[calc(100vh-5rem)] bg-[#1f1f1f] px-4 pb-28 pt-4 md:px-10">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-4">
          <BackButton />
          <h1 className="text-2xl font-bold tracking-wider text-[#f5f5f5]">Stiker Pesanan</h1>
          <span className="rounded-md bg-[#333] px-2 py-0.5 text-xs font-bold text-[#ababab]">
            {waitingCount} belum dicetak
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="sticker-size">
            Ukuran stiker
          </label>
          <select
            id="sticker-size"
            value={size.id}
            onChange={(event) => changeSize(event.target.value)}
            className="rounded-lg bg-[#262626] px-3 py-2 text-sm text-[#f5f5f5] outline-none"
          >
            {STICKER_SIZES.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={printSample}
            className="rounded-lg bg-[#262626] px-3 py-2 text-sm font-semibold text-[#f5f5f5] hover:bg-[#333]"
          >
            Tes Cetak
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={canAutoPrint && Boolean(autoSince)}
            onClick={toggleAuto}
            disabled={!canAutoPrint}
            title={canAutoPrint ? undefined : "Cetak otomatis hanya di laptop/PC"}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${
              canAutoPrint && autoSince ? "bg-[#a79981] text-[#101010]" : "bg-[#262626] text-[#ababab] hover:text-[#f5f5f5]"
            }`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${canAutoPrint && autoSince ? "bg-[#101010]" : "bg-[#555]"}`} />
            Cetak otomatis {canAutoPrint && autoSince ? "aktif" : "nonaktif"}
          </button>
        </div>
      </div>

      {isMenuError && (
        <p role="alert" className="mt-4 rounded-lg bg-red-950/40 px-4 py-3 text-sm text-red-300">
          Menu gagal dimuat, stiker belum bisa dicetak.
        </p>
      )}

      <div className="mt-5 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
        <div className="space-y-2">
          {ordersQuery.isPending ? (
            <p className="py-10 text-center text-sm text-[#ababab]">Memuat pesanan...</p>
          ) : ordersQuery.isError ? (
            <p role="alert" className="py-10 text-center text-sm text-red-300">
              Pesanan gagal dimuat.{" "}
              <button type="button" onClick={() => ordersQuery.refetch()} className="underline">
                Coba lagi
              </button>
            </p>
          ) : !rows.length ? (
            <div className="flex flex-col items-center gap-2 py-12 text-[#777]">
              <MdLabelOutline size={36} />
              <p className="text-sm">Belum ada pesanan dengan stiker hari ini.</p>
            </div>
          ) : (
            rows.map((row) => {
              const { order, stickers } = row;
              const isBusy = busyOrderId === order.id;
              const isFailed = failedOrderIds.has(order.id) && !order.stickersPrintedAt;
              const isSelected = selectedRow?.order.id === order.id;
              return (
                <article
                  key={order.id}
                  aria-label={`Stiker ${getDisplayOrderCode(order)}`}
                  className={`flex flex-col gap-3 rounded-lg bg-[#262626] p-4 sm:flex-row sm:items-center sm:justify-between ${
                    isSelected ? "ring-1 ring-[#a79981]" : ""
                  }`.trim()}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-[#f5f5f5]">
                      <span>{order.customerDetails?.name || "Guest"}</span>
                      {getStickerServiceLabel(order) && (
                        <span className="rounded bg-[#333] px-1.5 py-0.5 text-[11px] font-bold uppercase text-[#d6c7ae]">
                          {getStickerServiceLabel(order)}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-xs text-[#ababab]">
                      {getDisplayOrderCode(order)} · {formatJakartaTime(createdAtOf(order), { second: undefined })} ·{" "}
                      {stickers.length} stiker
                    </p>
                    <p className="mt-1 break-words text-sm text-[#d4d4d4]">{stickersSummary(stickers)}</p>
                  </button>
                  <div className="flex shrink-0 items-center gap-3">
                    <span
                      className={`text-xs font-semibold ${
                        order.stickersPrintedAt ? "text-[#9ccfa9]" : isFailed ? "text-red-300" : "text-[#f6d365]"
                      }`}
                    >
                      {isBusy
                        ? "Mencetak..."
                        : order.stickersPrintedAt
                          ? `Tercetak ${formatJakartaTime(order.stickersPrintedAt, { second: undefined })}`
                          : isFailed
                            ? "Gagal"
                            : "Belum dicetak"}
                    </span>
                    <button
                      type="button"
                      onClick={() => runPrint(row)}
                      disabled={Boolean(busyOrderId) || !isReady}
                      aria-label={`Cetak stiker ${getDisplayOrderCode(order)}`}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#a79981] px-3 py-2 text-sm font-bold text-[#101010] hover:bg-[#b9aa91] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <MdPrint size={18} />
                      {order.stickersPrintedAt ? "Cetak Ulang" : "Cetak"}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <aside className="rounded-lg bg-[#262626] p-3 xl:sticky xl:top-4 xl:self-start">
          <p className="mb-2 text-sm font-semibold text-[#f5f5f5]">
            {selectedRow ? `Preview ${getDisplayOrderCode(selectedRow.order)}` : "Contoh stiker"}
          </p>
          <iframe
            title="Preview stiker"
            srcDoc={previewHtml}
            className="h-[420px] w-full rounded-md bg-[#e9e6e1]"
          />
        </aside>
      </div>

      <BottomNav />
    </section>
  );
}
