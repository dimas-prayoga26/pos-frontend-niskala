import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { FaRobot } from "react-icons/fa";
import { formatSaldo } from "../../../shared/lib/format";
import { getPaymentSourceGap, startPaymentSourceMatch } from "../api";
import {
  formatMonth,
  formatPeriod,
  gapQuestion,
  offBy,
  periodView,
  salesFlows,
  saldoOf,
  saldoQuestion,
  saldoSources,
  shortName,
  sourceSummary,
  yearsOf,
} from "../utils/paymentGap";
import { salesTotals } from "../utils/gapSummary";
import { MonthChoices } from "./Choices";
import Difference from "./Difference";
import GapSummaryDialog from "./GapSummaryDialog";
import PaymentGapDialog from "./PaymentGapDialog";
import RemainderCard from "./RemainderCard";
import SheetFigure from "./SheetFigure";
import SpendingDialog from "./SpendingDialog";
import WhyButton from "./WhyButton";

const saldoClass = (value) => (value < 0 ? "text-red-400" : "");
const idOf = (source) => String(source.id);
const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;
// A run of Claude takes a minute or so; the report says when it is over.
const MATCHING_REFETCH_MS = 2500;

// A saldo at the end of a month, with that of the sheet and how far they are apart.
const SaldoCell = ({ saldo, label, onWhy }) => {
  const off = offBy(saldo);
  return (
    <td className={`whitespace-nowrap p-3 text-right align-top ${saldoClass(saldo.pos)}`}>
      {formatSaldo(saldo.pos)}
      <SheetFigure value={saldo.sheet} pos={saldo.pos} />
      {Boolean(off) && (
        <span className="flex items-center justify-end gap-2 text-xs text-[#ababab]">
          <span>Beda {formatSaldo(Math.abs(off))}</span>
          <WhyButton label={label} onClick={onWhy} />
        </span>
      )}
    </td>
  );
};

// Dashboard → Gap Rekening (admins): per rekening and month, pemasukan against
// pengeluaran, the gap between them, the saldo of Uang Tunai and Rek. Penjualan
// it leaves, and the real one. Cocokkan dengan AI (Claude) puts the Google Sheet's figures under them
// and, once it is done, opens them all side by side in a big modal.
export default function PaymentGapPage() {
  const report = useQuery({
    queryKey: ["payment-gap"],
    queryFn: getPaymentSourceGap,
    placeholderData: keepPreviousData,
    refetchInterval: (query) => (query.state.data?.data?.data?.match?.status === "running" ? MATCHING_REFETCH_MS : false),
  });
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState({ source: null, year: null, month: null, channel: null });
  const [openMonth, setOpenMonth] = useState(null);
  // The modal: null, "open", "whenDone" while a run was started from here, or
  // the question it opens on (Kenapa? in the table).
  const [summary, setSummary] = useState(null);
  // Rincian of the uang keluar: null, "sheet" or "pos".
  const [spendingSide, setSpendingSide] = useState(null);

  const startMatch = useMutation({
    mutationFn: () => startPaymentSourceMatch(),
    onSuccess: (response) => {
      queryClient.setQueryData(["payment-gap"], response);
      queryClient.removeQueries({ queryKey: ["payment-gap-reasons"] });
      queryClient.removeQueries({ queryKey: ["payment-gap-spending"] });
      setSummary("whenDone");
    },
    onError: (error) => enqueueSnackbar(errorMessage(error, "Pencocokan gagal dimulai."), { variant: "error" }),
  });

  const data = report.data?.data?.data;
  const sources = data?.sources || [];
  // Rek. Penjualan first: the sales come in and most belanja goes out there.
  const source =
    sources.find((row) => idOf(row) === picked.source) || sources.find((row) => row.role === "sales") || sources[0];
  const years = yearsOf(data?.months);
  const year = years.includes(picked.year) ? picked.year : years[0];
  // The filter: a month of that year, or null for all of them.
  const months = periodView(source, year).rows.map((row) => row.month);
  const month = months.includes(picked.month) ? picked.month : null;
  const view = periodView(source, month || year);
  // From the refetched report, so the dialog never edits an old figure.
  const openRow = view.rows.find((row) => row.month === openMonth);
  const match = data?.match;
  const isRunning = startMatch.isPending || match?.status === "running";
  const isSummaryOpen = summary === "whenDone" ? !isRunning && match?.status === "done" : Boolean(summary);
  const totals = salesTotals(sources, month || year);
  const channel = totals.channels.find(({ key }) => key === picked.channel) || totals.channels[0];
  const flows = salesFlows(sources, month || year);
  const { income: flowIncome, spending: flowSpending } = flows.at(-1);
  const hasSheetFlows = flowIncome.sheet !== null && flowSpending.sheet !== null;
  const period = formatPeriod(month ? [month] : months);
  const saldos = saldoSources(sources, source).map((option) => ({
    source: option,
    label: `Saldo ${shortName(option)}`,
    byMonth: saldoOf(option),
  }));

  return (
    <section
      aria-labelledby="payment-gap-page-title"
      className="container mx-auto rounded-lg bg-[#262626] p-4 text-[#f5f5f5]"
    >
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
        <h2 id="payment-gap-page-title" className="text-lg font-bold">
          Gap Rekening
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {years.length > 1 && (
            <label className="flex items-center gap-2 text-sm text-[#ababab]">
              Tahun
              <select
                value={year}
                onChange={(event) => setPicked((current) => ({ ...current, year: event.target.value }))}
                className="rounded-lg border border-[#444] bg-[#1f1f1f] px-3 py-2 text-[#f5f5f5] outline-none focus:border-[#a79981]"
              >
                {years.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(data?.sheet || isRunning) && (
            <button
              type="button"
              onClick={() => setSummary("open")}
              disabled={isRunning}
              className="rounded-lg border border-[#a79981]/60 px-4 py-2 text-sm font-bold text-[#d6c7ae] enabled:hover:bg-[#a79981]/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Lihat Hasil
            </button>
          )}
          {data && (
            <button
              type="button"
              onClick={() => startMatch.mutate()}
              disabled={isRunning}
              aria-busy={isRunning}
              className="flex items-center gap-2 rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:cursor-not-allowed disabled:opacity-80"
            >
              {isRunning ? (
                <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-[#101010] border-t-transparent" />
              ) : (
                <FaRobot aria-hidden="true" />
              )}
              {isRunning ? "AI mencocokkan..." : "Cocokkan dengan AI"}
            </button>
          )}
        </div>
      </div>
      {match?.status === "failed" && !isRunning && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {match.message}
        </p>
      )}

      {report.isError && !data ? (
        <p role="alert" className="py-6 text-red-300">
          Gap rekening gagal dimuat.{" "}
          <button type="button" onClick={() => report.refetch()} className="underline">
            Coba lagi
          </button>
        </p>
      ) : !source ? (
        <p className="py-6 text-center text-sm text-[#ababab]">
          {report.isPending ? "Memuat..." : "Belum ada rekening."}
        </p>
      ) : (
        <>
          {months.length > 1 && (
            <MonthChoices
              months={months}
              value={month}
              onChange={(value) => setPicked((current) => ({ ...current, month: value }))}
              className="mt-3"
            />
          )}
          <section aria-labelledby="payment-gap-income-title" className="mt-4">
            <h3 id="payment-gap-income-title" className="text-sm font-semibold text-[#ababab]">
              Uang Masuk {period}
            </h3>
            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
              {[
                [
                  <select
                    key="channel"
                    aria-label="Uang masuk dari"
                    value={channel.key}
                    onChange={(event) => setPicked((current) => ({ ...current, channel: event.target.value }))}
                    className="-my-1 -ml-1 max-w-full rounded border border-[#444] bg-[#1f1f1f] px-1 py-0.5 outline-none focus:border-[#a79981]"
                  >
                    {totals.channels.map(({ key, label }) => (
                      <option key={key} value={key}>
                        Total {label}
                      </option>
                    ))}
                  </select>,
                  channel.total,
                  "col-span-2 sm:col-span-1",
                ],
                ["Total Kasir (Tunai)", totals.cash],
                ["Total QRIS + Kasir", totals.both],
              ].map(([label, total, className = ""], index) => (
                <div key={index} className={`rounded-lg border border-[#333] bg-[#1f1f1f] p-3 sm:p-4 ${className}`}>
                  <dt className="text-sm font-semibold text-[#ababab]">{label}</dt>
                  <dd className="mt-1 tabular-nums">
                    <span className="block text-base font-bold sm:text-xl">{formatSaldo(total.pos)}</span>
                    <SheetFigure value={total.sheet} pos={total.pos} />
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="payment-gap-remainder-title" className="mt-4">
            <h3 id="payment-gap-remainder-title" className="text-sm font-semibold text-[#ababab]">
              Sisa Uang {period}
            </h3>
            <div className="mt-2 grid gap-2 sm:gap-3 lg:grid-cols-2">
              {hasSheetFlows && (
                <RemainderCard title="Sheet" side="sheet" flows={flows} onDetails={() => setSpendingSide("sheet")} />
              )}
              <RemainderCard title="POS" side="pos" flows={flows} onDetails={() => setSpendingSide("pos")} />
            </div>
          </section>

          <div role="group" aria-label="Rekening" className="mt-4 grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
            {sources.map((option) => {
              const isActive = option === source;
              const { gap, sheetGap, lastChecked } = sourceSummary(option, month);
              return (
                <button
                  key={idOf(option)}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setPicked((current) => ({ ...current, source: idOf(option) }))}
                  className={`flex flex-col items-start rounded-lg border bg-[#1f1f1f] p-3 text-left sm:p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d6c7ae] ${
                    isActive ? "border-[#a79981]" : "border-[#333] hover:border-[#555]"
                  }`}
                >
                  <span className={`block text-sm font-semibold ${isActive ? "text-[#d6c7ae]" : "text-[#ababab]"}`}>
                    {option.name}
                  </span>
                  <span className={`mt-1 block text-base font-bold tabular-nums sm:text-xl ${saldoClass(gap)}`}>{formatSaldo(gap)}</span>
                  <SheetFigure value={sheetGap} pos={gap} />
                  {lastChecked && (
                    <span className="mt-1 block text-xs text-[#ababab]">
                      Selisih {formatMonth(lastChecked.month)}: <Difference value={lastChecked.difference} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 overflow-x-auto rounded-md border border-[#333]">
            <table aria-label={`Gap ${source.name}`} className="w-full min-w-[1080px] text-left text-sm">
              <thead className="bg-[#1f1f1f] text-xs font-bold text-[#ababab]">
                <tr>
                  <th scope="col" className="sticky left-0 bg-[#1f1f1f] p-3">Bulan</th>
                  <th scope="col" className="p-3 text-right">Pemasukan</th>
                  <th scope="col" className="p-3 text-right">Pengeluaran</th>
                  <th scope="col" className="p-3 text-right">Gap</th>
                  {saldos.map(({ source: option, label }) => (
                    <th key={idOf(option)} scope="col" className="p-3 text-right">{label}</th>
                  ))}
                  <th scope="col" className="p-3 text-right">Saldo Asli</th>
                  <th scope="col" className="p-3 text-right">Selisih</th>
                  <th scope="col" className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {view.before && (
                  <tr className="border-t border-[#333] text-[#ababab]">
                    <th scope="row" colSpan={4} className="p-3 font-normal">Sebelum {month ? formatMonth(month) : year}</th>
                    {saldos.map(({ source: option, byMonth }) => {
                      const { pos, sheet } = byMonth.get(view.before);
                      return (
                        <td key={idOf(option)} className={`whitespace-nowrap p-3 text-right ${saldoClass(pos)}`}>
                          {formatSaldo(pos)}
                          <SheetFigure value={sheet} pos={pos} />
                        </td>
                      );
                    })}
                    <td colSpan={3} />
                  </tr>
                )}
                {view.rows.map((row) => (
                  <tr key={row.month} className="border-t border-[#333]">
                    <th scope="row" className="sticky left-0 whitespace-nowrap bg-[#262626] p-3 font-semibold">{formatMonth(row.month)}</th>
                    <td className="whitespace-nowrap p-3 text-right">
                      {formatSaldo(row.incomeTotal)}
                      {row.incomeTotal !== row.incomeCounted && (
                        <span className="block text-xs text-[#ababab]">Di POS {formatSaldo(row.incomeCounted)}</span>
                      )}
                      <SheetFigure value={row.sheet?.incomeTotal} pos={row.incomeTotal} />
                    </td>
                    <td className="whitespace-nowrap p-3 text-right">
                      {formatSaldo(row.spendingTotal)}
                      <SheetFigure value={row.sheet?.spendingTotal} pos={row.spendingTotal} />
                    </td>
                    <td className={`whitespace-nowrap p-3 text-right font-bold ${saldoClass(row.gap)}`}>
                      {formatSaldo(row.gap)}
                      <SheetFigure value={row.sheet?.gap} pos={row.gap} />
                      {row.sheet && (row.gap < 0 || Boolean(offBy(gapQuestion(source, row).total))) && (
                        <WhyButton
                          label={`Gap ${formatMonth(row.month)}`}
                          onClick={() => setSummary(gapQuestion(source, row))}
                          className="ml-auto block"
                        />
                      )}
                    </td>
                    {saldos.map(({ source: option, label, byMonth }) => (
                      <SaldoCell
                        key={idOf(option)}
                        saldo={byMonth.get(row.month)}
                        label={`${label} ${formatMonth(row.month)}`}
                        onWhy={() => setSummary(saldoQuestion(option, row.month))}
                      />
                    ))}
                    <td className="whitespace-nowrap p-3 text-right">
                      {row.actualBalance === null ? <span className="text-[#777]">-</span> : formatSaldo(row.actualBalance)}
                    </td>
                    <td className="whitespace-nowrap p-3 text-right">
                      <Difference value={row.difference} />
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        aria-label={`${source.id === null ? "Rincian" : "Cocokkan"} ${formatMonth(row.month)}`}
                        onClick={() => setOpenMonth(row.month)}
                        className="rounded-lg border border-[#a79981]/60 px-3 py-1.5 text-xs font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10"
                      >
                        {source.id === null ? "Rincian" : "Cocokkan"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              {/* Of one month the row says it all. */}
              {!month && (
                <tfoot className="border-t-2 border-[#444] bg-[#1f1f1f] font-bold tabular-nums">
                  <tr>
                    <th scope="row" className="sticky left-0 bg-[#1f1f1f] p-3">Total {year}</th>
                    <td className="whitespace-nowrap p-3 text-right">{formatSaldo(view.totals.income)}</td>
                    <td className="whitespace-nowrap p-3 text-right">{formatSaldo(view.totals.spending)}</td>
                    <td className={`whitespace-nowrap p-3 text-right ${saldoClass(view.totals.gap)}`}>{formatSaldo(view.totals.gap)}</td>
                    <td colSpan={saldos.length + 3} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </>
      )}

      {isSummaryOpen && data && (
        <GapSummaryDialog
          data={data}
          year={year}
          firstMonth={month}
          question={typeof summary === "object" ? summary : null}
          onClose={() => setSummary(null)}
        />
      )}
      {spendingSide && months.length > 0 && (
        <SpendingDialog
          sources={sources}
          months={months}
          firstSide={spendingSide}
          firstMonth={month}
          onClose={() => setSpendingSide(null)}
        />
      )}
      {openRow && (
        <PaymentGapDialog
          key={`${idOf(source)}-${openRow.month}`}
          source={source}
          row={openRow}
          sources={sources}
          onClose={() => setOpenMonth(null)}
        />
      )}
    </section>
  );
}
