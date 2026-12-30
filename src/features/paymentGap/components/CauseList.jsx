import { Fragment, useContext, useState } from "react";
import { FiChevronDown, FiExternalLink } from "react-icons/fi";
import { formatSaldo } from "../../../shared/lib/format";
import { OpenNotaContext } from "../utils/openNota";
import MoreOrLess from "./MoreOrLess";
import Rupiah from "./Rupiah";

const totalOf = (rows) => rows.reduce((sum, row) => sum + row.amount, 0);

// Opens the Google Sheet with the cell or rows selected.
export const SheetLink = ({ url, label }) => (
  <a
    href={url}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#a79981]/60 px-3 py-1.5 text-xs font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10"
  >
    {label}
    <FiExternalLink aria-hidden="true" />
  </a>
);

// A line that opens on a click. rowClass: how title and value share the row.
export const Fold = ({ title, note, value, rowClass = "", isOpenAtFirst = false, children }) => {
  const [isOpen, setIsOpen] = useState(isOpenAtFirst);
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block break-words font-semibold">{title}</span>
      {note && <span className="block text-xs text-[#ababab]">{note}</span>}
    </span>
  );
  const lineClass = `flex w-full items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-left ${rowClass}`;
  if (!children) {
    return <div className={lineClass}><span className="w-4 shrink-0" />{text}{value}</div>;
  }
  return (
    <>
      <button type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)} className={`${lineClass} hover:bg-[#2e2e2e]`}>
        <FiChevronDown aria-hidden="true" className={`shrink-0 text-[#ababab] transition-transform ${isOpen ? "rotate-180" : ""}`} />
        {text}
        {value}
      </button>
      {isOpen && <div className="grid gap-3 px-3 pb-3 sm:pl-10">{children}</div>}
    </>
  );
};

const CompareTable = ({ head, rows }) => (
  <table className="w-full text-xs sm:text-sm">
    <thead>
      <tr className="text-xs text-[#ababab]">
        <th scope="col"><span className="sr-only">Keterangan</span></th>
        {head.map((label) => <th key={label} scope="col" className="py-1 pl-2 text-right font-normal">{label}</th>)}
      </tr>
    </thead>
    <tbody>
      {rows.map(([label, ...cells]) => (
        <tr key={label} className="border-t border-[#333]">
          <th scope="row" className="py-1.5 text-left font-normal text-[#cfcfcf]">{label}</th>
          {cells.map((cell, index) => (
            <td key={index} className="py-1.5 pl-2 text-right tabular-nums">
              {typeof cell === "number" ? <MoreOrLess value={cell} /> : cell}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

export const listClass = "divide-y divide-[#333] text-sm";
const linkClass = "whitespace-nowrap text-[#d6c7ae] underline underline-offset-2 hover:text-[#f5f5f5]";
// notas: the nota it is on, each opens in Pengeluaran; link: its row in the
// sheet, or missing: that it has none.
export const Item = ({ name, when, notas = [], link, missing, value }) => {
  const openNota = useContext(OpenNotaContext);
  const about = [
    when,
    ...notas.map((nota) =>
      openNota ? (
        <button key={nota.id} type="button" title="Buka di Pengeluaran" onClick={() => openNota(nota)} className={linkClass}>
          Nota #{nota.id}
        </button>
      ) : (
        `Nota #${nota.id}`
      )
    ),
    link ? (
      <a href={link.url} target="_blank" rel="noopener noreferrer" className={linkClass}>
        {link.label} di sheet
      </a>
    ) : (
      missing
    ),
  ].filter(Boolean);
  return (
    <li className="flex items-start justify-between gap-3 py-1.5">
      <span className="min-w-0 break-words">
        {name}
        <span className="block text-xs text-[#ababab]">
          {about.map((part, index) => <Fragment key={index}>{index > 0 && " · "}{part}</Fragment>)}
        </span>
      </span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </li>
  );
};

// The belanja of a cause. They all go the same way, so the nominal will do; with
// a sign when they do not.
const Items = ({ items }) => {
  const isOneWay = items.every((item) => item.amount > 0) || items.every((item) => item.amount < 0);
  return (
    <ul className={listClass}>
      {items.map((item, index) => (
        <Item key={index} {...item} value={formatSaldo(isOneWay ? Math.abs(item.amount) : item.amount)} />
      ))}
    </ul>
  );
};

// The orders that can be the difference: the ones something points at, and the
// rest behind a button.
const OrdersToCheck = ({ label, common, leads, others }) => {
  const [isAll, setIsAll] = useState(false);
  const listOf = (title, orders) => (
    <section aria-label={title}>
      <h5 className="flex flex-wrap justify-between gap-x-3 text-xs text-[#ababab]">
        <span className="font-bold">{title}</span>
        <span className="tabular-nums">Total {formatSaldo(totalOf(orders))}</span>
      </h5>
      <ul className={listClass}>
        {orders.map(({ code, when, marks, amount }) => (
          <Item key={code} name={code} when={[when, ...marks].join(" · ")} value={formatSaldo(amount)} />
        ))}
      </ul>
    </section>
  );
  return (
    <>
      {leads.length > 0 &&
        listOf(`Cek ${leads.length} order ${label} ini${common.length ? ` (${common.join(", ")})` : ""}`, leads)}
      {isAll && listOf(`${others.length} order ${label}${leads.length ? " lainnya" : ""}`, others)}
      {others.length > 0 && (
        <button type="button" onClick={() => setIsAll(!isAll)} aria-expanded={isAll} className="justify-self-start text-xs font-semibold text-[#d6c7ae] underline underline-offset-2">
          {isAll ? "Tutup" : `Lihat ${others.length} order ${label}${leads.length ? " lainnya" : ""}`}
        </button>
      )}
    </>
  );
};

// Sheet, POS and Selisih of a line: under each other with the cards above. In a
// narrow place they go under the title, each with its name.
const COLUMNS = ["Sheet", "POS", "Selisih"];
const layoutOf = (isNarrow) => ({
  row: `flex-wrap ${isNarrow ? "" : "md:flex-nowrap"}`,
  figures: `grid w-full shrink-0 grid-cols-3 gap-2 ${isNarrow ? "" : "md:w-auto md:grid-cols-[repeat(3,7.25rem)] md:text-right"}`,
  name: `block text-xs text-[#ababab] ${isNarrow ? "" : "md:sr-only"}`,
  head: `hidden ${isNarrow ? "" : "md:grid"}`,
});
const Figures = ({ sheet, pos, amount, layout }) => (
  <span className={`${layout.figures} tabular-nums`}>
    {[sheet, pos].map((value, index) => (
      <span key={COLUMNS[index]}>
        <span className={layout.name}>{COLUMNS[index]} </span>
        {value === null ? <span className="text-[#777]">-</span> : <Rupiah value={value} />}
      </span>
    ))}
    <span>
      <span className={layout.name}>Selisih </span>
      <MoreOrLess value={amount} />
    </span>
  </span>
);

// What makes uang masuk, or uang keluar, differ: one line per cause with what
// the sheet and the POS have for it, adding up to the Selisih. A click opens
// the figures, orders or belanja behind it.
export default function CauseList({ title, causes, total, isOnly = false, isNarrow = false }) {
  const layout = layoutOf(isNarrow);
  return (
    <section aria-label={`Penyebab ${title}`} className="overflow-hidden rounded-lg border border-[#333] bg-[#262626] text-sm">
      <div className="flex items-center justify-between gap-3 bg-[#1a1a1a] px-3 py-2">
        <h5 className="font-bold text-[#d6c7ae]">{title}</h5>
        <span aria-hidden="true" className={`${layout.figures} ${layout.head} text-xs text-[#ababab]`}>
          {COLUMNS.map((name) => <span key={name}>{name}</span>)}
        </span>
      </div>
      <ul className="divide-y divide-[#333]">
        {causes.map(({ title: cause, note, detail, ...figures }) => (
          <li key={`${cause}|${note}`}>
            <Fold
              title={cause}
              note={note}
              rowClass={layout.row}
              value={<Figures {...figures} layout={layout} />}
              isOpenAtFirst={isOnly && causes.length === 1}
            >
              {detail && (
                <>
                  {detail.table && <CompareTable {...detail.table} />}
                  {detail.notes?.map((text) => <p key={text} className="text-[#cfcfcf]">{text}</p>)}
                  {detail.orders && <OrdersToCheck {...detail.orders} />}
                  {detail.items && <Items items={detail.items} />}
                  {detail.link && <div><SheetLink {...detail.link} /></div>}
                </>
              )}
            </Fold>
          </li>
        ))}
      </ul>
      {causes.length > 1 && (
        <p className="flex items-start justify-between gap-3 border-t border-[#444] bg-[#1f1f1f] px-3 py-2.5 font-bold">
          <span>Total selisih {title.toLowerCase()}</span>
          <span className="text-right tabular-nums">
            <MoreOrLess value={total} />
            {Boolean(total) && (
              <span className="block text-xs font-normal text-[#cfcfcf]">POS lebih {total > 0 ? "banyak" : "sedikit"}</span>
            )}
          </span>
        </p>
      )}
    </section>
  );
}
