import { useQuery } from "@tanstack/react-query";
import { formatSaldo } from "../../../shared/lib/format";
import { getPaymentSourceGapReasons } from "../api";
import { causesOf } from "../utils/gapReasons";
import { formatDay, formatMonth, notasOf } from "../utils/paymentGap";
import CauseList, { Fold, Item, listClass, SheetLink } from "./CauseList";

const STALE_MS = 60 * 1000;
const isMinus = (figures) => Boolean(figures) && Math.round(figures.gap) < 0;

// One side of a gap that is a minus, the sheet or the POS: how much more went
// out than came in, and what cost most.
const Minus = ({ side, figures, biggest, isOpenAtFirst }) => (
  <section aria-label={`Kenapa minus di ${side}`} className="min-w-0 rounded-lg border border-[#333] bg-[#262626] text-sm">
    <Fold
      title={isMinus(figures) ? `Kenapa gap di ${side} minus?` : `Gap di ${side} tidak minus`}
      note={
        <>
          <span className="whitespace-nowrap">Keluar {formatSaldo(figures.spendingTotal)},</span>{" "}
          <span className="whitespace-nowrap">masuk {formatSaldo(figures.incomeTotal)}</span>
        </>
      }
      value={
        <span className={`shrink-0 font-semibold tabular-nums ${isMinus(figures) ? "text-red-400" : ""}`}>
          {formatSaldo(figures.gap)}
        </span>
      }
      isOpenAtFirst={isOpenAtFirst}
    >
      {biggest.length > 0 && (
        <div>
          <h5 className="text-xs font-bold text-[#ababab]">Pengeluaran terbesar</h5>
          <ul className={listClass}>
            {biggest.map(({ name, date, category, amount, nota, line, url }, index) => (
              <Item
                key={index}
                name={name}
                when={[date && formatDay(date), category].filter(Boolean).join(" · ")}
                notas={notasOf([{ nota, category, date }])}
                link={url && { url, label: `Baris ${line}` }}
                value={formatSaldo(amount)}
              />
            ))}
          </ul>
        </div>
      )}
    </Fold>
  </section>
);

// Kenapa?: why a figure of a month is not the sheet's, or why its gap is a
// minus. It changes nothing. figure: { sheet, pos } of the spending asked
// about; gap: { sheet, pos } when that is asked about;
// isNarrow: there is no room for the figures next to a cause.
export default function GapReasons({ month, scope, figure, gap, sources, heading = "Penyebabnya", isNarrow = false }) {
  const report = useQuery({
    queryKey: ["payment-gap-reasons", month],
    queryFn: () => getPaymentSourceGapReasons(month),
    staleTime: STALE_MS,
    retry: false,
  });
  if (report.isPending) {
    return <p role="status" className="py-4 text-sm text-[#d6c7ae]">Mencari penyebabnya di sheet...</p>;
  }
  if (report.isError) {
    return (
      <p role="alert" className="py-4 text-sm text-red-300">
        {report.error?.response?.data?.message || "Penyebabnya gagal dimuat."}{" "}
        <button type="button" onClick={() => report.refetch()} className="underline">
          Coba lagi
        </button>
      </p>
    );
  }

  const data = report.data.data.data;
  const { groups, link } = causesOf(data, scope, { figure, sources, monthLabel: formatMonth(month).split(" ")[0] });
  const hasMinus = Boolean(gap) && (isMinus(gap.sheet) || isMinus(gap.pos));

  return (
    <div className="grid gap-3">
      {data.isChanged && (
        <p className="text-sm text-[#f6b100]">Sheet sudah berubah sejak dicocokkan. Klik Cocokkan dengan AI lagi.</p>
      )}
      {!data.isReadable && scope.type !== "income" && (
        <p className="text-sm text-[#f6b100]">Susunan tab bulan ini di sheet tidak dikenali, jadi notanya tidak bisa dibandingkan.</p>
      )}
      {groups.length > 0 && (
        <section aria-label="Kenapa beda dengan sheet">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold">{heading}</h4>
            {link && <SheetLink {...link} />}
          </div>
          <div className="grid gap-3">
            {groups.map((group) => <CauseList key={group.title} {...group} isOnly={groups.length === 1} isNarrow={isNarrow} />)}
          </div>
        </section>
      )}
      {hasMinus && (
        <div className="grid items-start gap-3 md:grid-cols-2">
          {[["sheet", gap.sheet, data.biggest.sheet], ["POS", gap.pos, data.biggest.pos]]
            .filter(([, figures]) => figures)
            .map(([side, figures, biggest]) => (
              <Minus
                key={side}
                side={side}
                figures={figures}
                biggest={biggest.filter((item) => item.sourceId === scope.source)}
                isOpenAtFirst={!groups.length}
              />
            ))}
        </div>
      )}
      {!groups.length && !hasMinus && <p className="py-2 text-sm text-[#ababab]">Belum ketemu penyebabnya.</p>}
    </div>
  );
}
