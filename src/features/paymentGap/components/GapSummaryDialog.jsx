import { useEffect, useRef, useState } from "react";
import { FiArrowLeft, FiX } from "react-icons/fi";
import { monthSummary, yearSummary } from "../utils/gapSummary";
import { formatMonth, offBy } from "../utils/paymentGap";
import Difference from "./Difference";
import GapReasons from "./GapReasons";
import MoreOrLess from "./MoreOrLess";
import Rupiah from "./Rupiah";
import WhyButton from "./WhyButton";

const saldoClass = (value) => (value < 0 ? "text-red-400" : "");
const shortMonth = (month) => formatMonth(month).split(" ")[0];
const headClass = "px-1.5 py-2 sm:px-3 text-xs font-bold text-[#ababab]";
const cellClass = "whitespace-nowrap px-1 py-2 sm:px-3 text-right tabular-nums";
// Selisih, with Kenapa?, stays in sight where a phone has to scroll a wide table.
const stickyClass = "sticky right-0 border-l border-[#333] sm:static sm:border-l-0";

const Money = ({ value, className = "" }) => (
  <td className={`${cellClass} ${saldoClass(value)} ${className}`}>
    {value === null ? <span className="text-[#777]">-</span> : <Rupiah value={value} />}
  </td>
);
// onWhy: Kenapa? under a figure that differs, or (isGap) that is a minus.
const Off = ({ sheet, pos, label, isGap = false, className = "", onWhy }) => {
  const off = offBy({ sheet, pos });
  const canAsk = onWhy && off !== null && (off !== 0 || (isGap && pos < 0));
  return (
    <td className={`${cellClass} ${className}`}>
      <Difference value={off} isInTable />
      {canAsk && <WhyButton label={label} onClick={onWhy} className="ml-auto block" />}
    </td>
  );
};
const Line = ({ label, sheet, pos, isTyped = false, isTotal = false, isGap = false, onWhy }) => (
  <tr className={isTotal ? "border-t-2 border-[#444] font-bold" : "border-t border-[#333]"}>
    <th scope="row" className={`px-2 py-2 text-left sm:px-3 ${isTotal ? "" : "font-normal"}`}>
      {label}
      {isTyped && <span className="block text-xs text-[#ababab]">POS diisi manual</span>}
    </th>
    <Money value={sheet} />
    <Money value={pos} />
    <Off sheet={sheet} pos={pos} label={label} isGap={isGap} onWhy={onWhy} />
  </tr>
);

// A table as in the sheet, with the formula of its last row under it.
const Card = ({ title, formula, isUnsure = false, className = "", children }) => (
  <section aria-label={title} className={`min-w-0 overflow-hidden rounded-lg border border-[#333] bg-[#262626] ${className}`}>
    <h3 className="px-3 py-2.5 font-bold">{title}</h3>
    <div className="overflow-x-auto [scrollbar-color:#555_transparent] [scrollbar-width:thin]">{children}</div>
    {isUnsure && <p className="px-3 pt-2 text-xs text-[#f6b100]">Total dari sheet tidak ditemukan di sheet, cek lagi.</p>}
    <p className="border-t border-[#333] px-3 py-2 text-xs text-[#ababab]">{formula}</p>
  </section>
);
const LinesTable = ({ children }) => (
  <table className="w-full text-xs sm:text-sm">
    <thead className="bg-[#1f1f1f]">
      <tr>
        <th scope="col" className={`${headClass} text-left`}>Keterangan</th>
        <th scope="col" className={`${headClass} text-right`}>Sheet</th>
        <th scope="col" className={`${headClass} text-right`}>POS</th>
        <th scope="col" className={`${headClass} text-right`}>Selisih</th>
      </tr>
    </thead>
    <tbody>{children}</tbody>
  </table>
);
// onWhy(line): line is null for the total.
const LinesCard = ({ title, lines, total, isTotalFound, onWhy }) => (
  <Card title={title} isUnsure={!isTotalFound} formula={`Total = ${lines.map((line) => line.label).join(" + ") || "0"}`}>
    <LinesTable>
      {lines.map(({ key, ...line }) => <Line key={key} {...line} onWhy={() => onWhy({ key, ...line })} />)}
      <Line label="Total" {...total} isTotal onWhy={() => onWhy(null)} />
    </LinesTable>
  </Card>
);

const YearView = ({ data, year, onWhy }) => {
  const { gap, cash } = yearSummary(data, year);
  // A total of cash: first in which months it differs.
  const askCash = (title, field, scope) =>
    onWhy({
      title,
      total: cash[field],
      months: cash.months[field]
        .filter((row) => offBy(row))
        .map((row) => ({ ...row, ask: { title, month: row.month, scope, total: row, figure: row } })),
    });
  return (
    <div className="grid gap-4">
      {gap && (
        <Card
          title={`Gap ${gap.name}`}
          formula={`Gap = ${gap.channels.join(" + ")} − Pengeluaran ${gap.name}`}
        >
          <table className="w-full text-xs sm:min-w-[820px] sm:text-sm">
            <thead className="bg-[#1f1f1f]">
              <tr>
                <th scope="col" rowSpan={2} className={`${headClass} text-left align-bottom`}>Bulan</th>
                <th scope="colgroup" colSpan={2} className={`${headClass} border-l border-[#333] text-center`}>Pemasukan</th>
                <th scope="colgroup" colSpan={2} className={`${headClass} border-l border-[#333] text-center`}>Pengeluaran</th>
                <th scope="colgroup" colSpan={2} className={`${headClass} border-l border-[#333] text-center`}>Gap</th>
                <th scope="col" rowSpan={2} className={`${headClass} bg-[#1f1f1f] text-right align-bottom ${stickyClass}`}>
                  Selisih Gap
                </th>
              </tr>
              <tr>
                {["Sheet", "POS", "Sheet", "POS", "Sheet", "POS"].map((label, index) => (
                  <th key={index} scope="col" className={`${headClass} pt-0 text-right font-normal`}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...gap.rows, { month: null, ...gap.totals }].map((row) => (
                <tr
                  key={row.month || "total"}
                  className={row.month ? "border-t border-[#333]" : "border-t-2 border-[#444] font-bold"}
                >
                  <th scope="row" className={`px-2 py-2 text-left sm:px-3 ${row.month ? "font-semibold" : ""}`}>
                    {row.month ? shortMonth(row.month) : "Total"}
                  </th>
                  <Money value={row.income.sheet} />
                  <Money value={row.income.pos} />
                  <Money value={row.spending.sheet} />
                  <Money value={row.spending.pos} />
                  <Money value={row.gap.sheet} className="font-bold" />
                  <Money value={row.gap.pos} className="font-bold" />
                  <Off
                    {...row.gap}
                    isGap
                    className={`bg-[#262626] ${stickyClass}`}
                    label={`Gap ${row.month ? shortMonth(row.month) : "Total"}`}
                    onWhy={row.month ? () => onWhy(row.ask) : undefined}
                  />
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {cash && (
        <Card
          title={cash.name}
          className="lg:max-w-2xl"
          formula="Tunai Seharusnya = Pemasukan Tunai − Pengeluaran Tunai. Kurang/Lebih = Tunai Asli − Tunai Seharusnya"
        >
          <LinesTable>
            <Line
              label="Pemasukan Tunai"
              {...cash.income}
              onWhy={() => askCash("Pemasukan Tunai", "income", { type: "income", key: "tunai" })}
            />
            <Line
              label="Pengeluaran Tunai"
              {...cash.spending}
              onWhy={() => askCash("Pengeluaran Tunai", "spending", { type: "spending", source: cash.id })}
            />
            <Line label="Tunai Seharusnya" {...cash.expected} isTotal />
            <Line label="Tunai Asli" {...cash.actual} />
            <tr className="border-t border-[#333] font-bold">
              <th scope="row" className="px-2 py-2 text-left sm:px-3">Kurang/Lebih</th>
              {["sheet", "pos"].map((side) => (
                <Money
                  key={side}
                  value={cash.actual[side] === null || cash.expected[side] === null ? null : cash.actual[side] - cash.expected[side]}
                />
              ))}
              <td />
            </tr>
          </LinesTable>
        </Card>
      )}
    </div>
  );
};

const MonthView = ({ data, month, onWhy }) => {
  const { income, spending, sources, gap } = monthSummary(data, month);
  const name = shortMonth(month);
  const askIncome = (line, total = income.total) =>
    onWhy({
      title: line ? `Pemasukan ${line.label}` : "Total Pendapatan",
      month,
      scope: { type: "income", key: line?.key },
      total: line || total,
    });
  const askSpending = (source, label, card) => (line) =>
    onWhy({
      title: line ? `${line.label} ${label}` : `Pengeluaran ${label}`,
      month,
      scope: { type: "spending", source, category: line?.key },
      total: line || card.total,
      figure: line || card.total,
    });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <LinesCard title={`Pendapatan ${name}`} {...income} onWhy={askIncome} />
      <LinesCard
        title={`Pengeluaran ${name} (Semua Rekening)`}
        {...spending}
        onWhy={askSpending("all", "Semua Rekening", spending)}
      />
      {gap && (
        <Card
          title={`Gap ${name}`}
          formula={`Gap = ${gap.income.lines.map((line) => line.label).join(" + ") || "0"} − Pengeluaran ${gap.name}`}
        >
          <LinesTable>
            {gap.income.lines.map(({ key, ...line }) => (
              <Line key={key} {...line} onWhy={() => askIncome({ key, ...line })} />
            ))}
            <Line
              label={`Pengeluaran ${gap.name}`}
              {...gap.spending}
              onWhy={() => askSpending(gap.id, gap.name, { total: gap.spending })(null)}
            />
            <Line label="Gap" {...gap.total} isTotal isGap onWhy={() => onWhy(gap.ask)} />
          </LinesTable>
        </Card>
      )}
      {sources.map((source) => (
        <LinesCard
          key={source.id ?? "none"}
          title={`Pengeluaran ${source.name}`}
          {...source}
          onWhy={askSpending(source.id, source.name, source)}
        />
      ))}
    </div>
  );
};

// One side of the figure asked about: Sheet, POS or Selisih. rows: [{ label,
// value, note }], the figure itself last; of a gap or a saldo what came in and
// went out is above it. The rows of the three cards stay level.
const FigureCard = ({ title, rows, children }) => (
  <section
    aria-label={title}
    className="row-span-4 grid min-w-0 content-start gap-y-1.5 rounded-lg bg-[#262626] p-2 text-sm [grid-template-rows:subgrid] sm:p-3"
  >
    <h4 className="text-xs font-bold text-[#d6c7ae]">{title}</h4>
    <dl className="row-span-3 grid content-start gap-y-1.5 [grid-template-rows:subgrid]">
      {rows.map(({ label, value, note }, index) => (
        <div
          key={index}
          className={`sm:flex sm:justify-between sm:gap-2 ${
            index === rows.length - 1 ? `font-semibold ${index ? "border-t border-[#444] pt-1.5" : ""}` : ""
          }`}
        >
          <dt className={label ? "text-xs leading-5 text-[#ababab]" : "sr-only"}>{label || title}</dt>
          <dd className={`tabular-nums ${label ? "sm:text-right" : ""}`}>
            <span className="whitespace-nowrap">{children(value)}</span>
            {note && <span className="block text-xs font-normal text-[#cfcfcf]">{note}</span>}
          </dd>
        </div>
      ))}
    </dl>
  </section>
);
const Figures = ({ total, flow }) => {
  const lines = [
    ...(flow ? [{ label: "Uang masuk", ...flow.income }, { label: "Uang keluar", ...flow.spending }] : []),
    { ...total, label: flow?.label },
  ];
  // Of two minuses the bigger figure is the smaller minus.
  const isMinus = total.sheet < 0 && total.pos < 0;
  const noteOf = (off, isTotal) => {
    if (!off) return null;
    if (!flow || !isTotal) return `POS lebih ${off > 0 ? "banyak" : "sedikit"}`;
    return isMinus ? `Minus di POS lebih ${off > 0 ? "kecil" : "besar"}` : `POS lebih ${off > 0 ? "besar" : "kecil"}`;
  };
  return (
    <div className="my-3 grid grid-cols-3 gap-x-2">
      {[["Sheet", "sheet"], ["POS", "pos"]].map(([title, side]) => (
        <FigureCard key={side} title={title} rows={lines.map((line) => ({ label: line.label, value: line[side] }))}>
          {(value) => (value === null ? "-" : <span className={saldoClass(value)}><Rupiah value={value} /></span>)}
        </FigureCard>
      ))}
      <FigureCard
        title="Selisih POS dari sheet"
        rows={lines.map((line, index) => ({
          label: line.label,
          value: offBy(line),
          note: noteOf(offBy(line), index === lines.length - 1),
        }))}
      >
        {(value) => <MoreOrLess value={value} />}
      </FigureCard>
    </div>
  );
};

// The answer to Kenapa?: the figure asked about, the months that make it differ
// (of a total, or a saldo), then why.
const WhyView = ({ why, sources, onWhy, onBack }) => (
  <div className="mx-auto max-w-3xl">
    <button
      type="button"
      onClick={onBack}
      className="flex items-center gap-2 rounded-lg py-2 pr-3 text-sm font-semibold text-[#d6c7ae] hover:text-[#f5f5f5]"
    >
      <FiArrowLeft aria-hidden="true" /> Kembali
    </button>
    <h3 className="text-base font-bold">
      Kenapa {why.title}
      {why.month ? ` ${formatMonth(why.month)}` : ""} {offBy(why.total) ? "beda" : "minus"}?
    </h3>
    {why.flow?.since && (
      <p className="mt-0.5 text-xs text-[#ababab]">Dijumlahkan dari {formatMonth(why.flow.since)}</p>
    )}
    <Figures total={why.total} flow={why.flow} />
    {why.months && (
      <ul aria-label="Selisih per bulan" className="mb-3 divide-y divide-[#333] rounded-lg border border-[#333] bg-[#262626] px-3 text-sm">
        {why.months.map((row) => (
          <li key={row.month} className="flex items-center justify-between gap-3 py-2">
            <span className="font-semibold">{formatMonth(row.month)}</span>
            <span className="flex items-center gap-4 tabular-nums">
              <Difference value={offBy(row)} />
              {row.ask && <WhyButton label={formatMonth(row.month)} onClick={() => onWhy(row.ask)} />}
            </span>
          </li>
        ))}
      </ul>
    )}
    {why.scope && (
      <GapReasons
        month={why.month}
        scope={why.scope}
        figure={why.figure}
        gap={why.gap}
        sources={sources}
        heading={why.months && `Penyebab di ${formatMonth(why.month)}`}
      />
    )}
  </div>
);

// What came in and went out, sheet and POS side by side, in the tables and with
// the formulas of the sheet's SUMMARY tab: all months, or one of them. Kenapa?
// next to a figure that differs says why, with links to the sheet.
// question: what was asked in the table of the page, answered first.
export default function GapSummaryDialog({ data, year, question = null, onClose }) {
  const [month, setMonth] = useState(question?.month || null);
  // What was asked with Kenapa?, the last one on top.
  const [asked, setAsked] = useState(question ? [question] : []);
  const why = asked.at(-1);
  const scroller = useRef(null);
  const months = data.months.filter((item) => item.startsWith(`${year}-`));
  // Kenapa? can lead to another month than the one it was asked in.
  const shownMonth = why ? why.month || null : month;

  const ask = (question) => {
    setAsked((current) => [...current, question]);
    scroller.current?.scrollTo?.(0, 0);
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gap-summary-title"
    >
      <div className="flex max-h-full w-full max-w-6xl flex-col rounded-xl bg-[#1f1f1f] text-[#f5f5f5] shadow-xl">
        <header className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-5">
          <h2 id="gap-summary-title" className="text-lg font-bold">
            Pemasukan & Pengeluaran {year}
          </h2>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="rounded-lg p-2 text-xl text-[#ababab] hover:bg-[#333] hover:text-[#f5f5f5]"
          >
            <FiX aria-hidden="true" />
          </button>
        </header>
        <div role="group" aria-label="Bulan" className="flex shrink-0 gap-2 overflow-x-auto scrollbar-hide px-4 py-3 sm:px-5">
          {[null, ...months].map((item) => (
            <button
              key={item || "all"}
              type="button"
              aria-pressed={shownMonth === item}
              onClick={() => {
                setMonth(item);
                setAsked([]);
              }}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold ${
                shownMonth === item ? "bg-[#a79981] text-[#101010]" : "bg-[#262626] text-[#ababab] hover:text-[#f5f5f5]"
              }`}
            >
              {item ? shortMonth(item) : "Semua Bulan"}
            </button>
          ))}
        </div>
        {data.match?.status === "failed" && (
          <p role="alert" className="px-4 pb-3 text-sm text-red-300 sm:px-5">{data.match.message}</p>
        )}
        <div
          ref={scroller}
          className="min-h-0 overflow-y-auto px-4 pb-5 sm:px-5 [scrollbar-color:#555_transparent] [scrollbar-width:thin]"
        >
          {why ? (
            <WhyView why={why} sources={data.sources} onWhy={ask} onBack={() => setAsked((current) => current.slice(0, -1))} />
          ) : month ? (
            <MonthView data={data} month={month} onWhy={ask} />
          ) : (
            <YearView data={data} year={year} onWhy={ask} />
          )}
        </div>
      </div>
    </div>
  );
}
