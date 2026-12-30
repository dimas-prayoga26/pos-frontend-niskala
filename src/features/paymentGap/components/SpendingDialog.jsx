import { useContext, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatSaldo } from "../../../shared/lib/format";
import { getPaymentSourceGapSpending } from "../api";
import { OpenNotaContext } from "../utils/openNota";
import { formatMonth, formatPeriod, shortName } from "../utils/paymentGap";
import { outsideSummary, spendingGroups, spendingItem } from "../utils/spendingDetails";
import { Fold, Item, listClass, SheetLink } from "./CauseList";
import Choices, { MonthChoices } from "./Choices";
import DialogFrame from "./DialogFrame";

const STALE_MS = 60 * 1000;
const FIRST_ITEMS = 20;
const shortMonth = (month) => formatMonth(month).split(" ")[0];

// The barang of a kategori, the biggest first; the rest behind a button.
const Items = ({ items, itemOf }) => {
  const [isAll, setIsAll] = useState(false);
  return (
    <div>
      <ul className={listClass}>
        {(isAll ? items : items.slice(0, FIRST_ITEMS)).map((item, index) => (
          <Item key={index} {...itemOf(item)} value={formatSaldo(item.amount)} />
        ))}
      </ul>
      {items.length > FIRST_ITEMS && (
        <button
          type="button"
          aria-expanded={isAll}
          onClick={() => setIsAll(!isAll)}
          className="mt-2 text-xs font-semibold text-[#d6c7ae] underline underline-offset-2"
        >
          {isAll ? "Tutup" : `Lihat semua ${items.length} barang`}
        </button>
      )}
    </div>
  );
};

const Spending = ({ details, side, source, month, sources }) => {
  const { total, groups } = spendingGroups(details[side], { source, month });
  const outside = side === "sheet" ? outsideSummary({ sources, details, source, month }) : [];
  const unread = side === "sheet" ? details.months.filter((row) => !row.isReadable && (month === null || row.month === month)) : [];
  const tab = side === "sheet" && details.months.find((row) => row.month === month && row.url);
  const nameOf = (id) => shortName(sources.find((option) => option.id === id));
  const isReadable = (item) => details.months.some((row) => row.month === item.month && row.isReadable);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <p className="text-sm text-[#ababab]">
          Total <span className="ml-1 text-lg font-bold tabular-nums text-[#f5f5f5]">{formatSaldo(total)}</span>
        </p>
        {tab && <SheetLink url={tab.url} label={`Tab ${shortMonth(month)} di sheet`} />}
      </div>
      {unread.length > 0 && (
        <p className="pb-3 text-sm text-[#f6b100]">
          Tab {unread.map((row) => shortMonth(row.month)).join(", ")} di sheet tidak bisa dibaca.
        </p>
      )}
      {groups.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#ababab]">Tidak ada uang keluar.</p>
      ) : (
        <ul aria-label="Uang keluar per kategori" className="divide-y divide-[#333] overflow-hidden rounded-lg border border-[#333] bg-[#262626] text-sm">
          {groups.map((group) => (
            // Another choice starts with the lines closed and short again.
            <li key={`${side}|${source}|${month}|${group.category}`}>
              <Fold
                title={group.category}
                note={`${group.items.length} barang · ${group.share}%`}
                value={<span className="shrink-0 font-semibold tabular-nums">{formatSaldo(group.total)}</span>}
              >
                <Items
                  items={group.items}
                  itemOf={(item) => spendingItem(item, { side, sourceName: nameOf(item.sourceId), isReadable: isReadable(item) })}
                />
              </Fold>
            </li>
          ))}
        </ul>
      )}
      {outside.length > 0 && (
        <section aria-label="Beda dengan SUMMARY" className="mt-4 rounded-lg border border-[#333] bg-[#262626] p-3 text-sm">
          <h3 className="font-bold text-[#f6b100]">Beda dengan SUMMARY</h3>
          <ul className={listClass}>
            {outside.map((row) => (
              <li key={`${row.month}|${row.source.id}|${row.category}`} className="py-1.5">
                {shortMonth(row.month)} · {shortName(row.source)} · {row.category}
                <span className="block text-xs text-[#ababab]">
                  Di tab {shortMonth(row.month)} {formatSaldo(row.tab)}, di SUMMARY {formatSaldo(row.summary)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};

// Rincian of Sisa Uang: what the uang keluar of Uang Tunai and Rek. Penjualan
// went to, per kategori and barang, each with its row in the Google Sheet.
// first: { side, source, month } it opens on; side: "sheet" or "pos", the card it
// was opened from; source and month: null for all of them.
export default function SpendingDialog({ sources, months, first, onClose }) {
  const year = months[0].slice(0, 4);
  const [side, setSide] = useState(first.side);
  const [source, setSource] = useState(first.source ?? null);
  const [month, setMonth] = useState(first.month ?? null);
  const report = useQuery({
    queryKey: ["payment-gap-spending", year],
    queryFn: () => getPaymentSourceGapSpending(year),
    staleTime: STALE_MS,
    retry: false,
  });
  const details = report.data?.data?.data;
  // Without a sheet there is only the POS to show.
  const shownSide = details && !details.hasSheet ? "pos" : side;
  // Back from a nota, the same list is open again.
  const openNota = useContext(OpenNotaContext);
  const openNotaFromHere = openNota && ((nota) => openNota(nota, { spending: { side: shownSide, source, month } }));

  return (
    <DialogFrame id="gap-spending-title" title={`Uang Keluar ${formatPeriod(months)}`} widthClass="max-w-3xl" onClose={onClose}>
      <div className="grid shrink-0 gap-2 px-4 py-3 sm:px-5">
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {(!details || details.hasSheet) && (
            <Choices
              label="Catatan"
              options={[{ value: "sheet", label: "Sheet" }, { value: "pos", label: "POS" }]}
              value={shownSide}
              onChange={setSide}
            />
          )}
          <Choices
            label="Rekening"
            options={[
              { value: null, label: "Semua" },
              ...sources.filter((option) => option.role).map((option) => ({ value: option.id, label: shortName(option) })),
            ]}
            value={source}
            onChange={setSource}
          />
        </div>
        <MonthChoices months={months} value={month} onChange={setMonth} />
      </div>
      <div className="min-h-0 overflow-y-auto px-4 pb-5 sm:px-5 [scrollbar-color:#555_transparent] [scrollbar-width:thin]">
        {report.isPending ? (
          <p role="status" className="py-4 text-sm text-[#d6c7ae]">Membaca catatannya...</p>
        ) : !details ? (
          <p role="alert" className="py-4 text-sm text-red-300">
            {report.error?.response?.data?.message || "Rinciannya gagal dimuat."}{" "}
            <button type="button" onClick={() => report.refetch()} className="underline">
              Coba lagi
            </button>
          </p>
        ) : (
          <>
            {details.message && <p role="alert" className="pb-3 text-sm text-[#f6b100]">{details.message}</p>}
            <OpenNotaContext.Provider value={openNotaFromHere}>
              <Spending details={details} side={shownSide} source={source} month={month} sources={sources} />
            </OpenNotaContext.Provider>
          </>
        )}
      </div>
    </DialogFrame>
  );
}
