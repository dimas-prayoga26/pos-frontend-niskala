import Rupiah from "./Rupiah";

const ROWS = [
  { label: "Uang Masuk", amountOf: ({ income }) => income },
  { label: "− Uang Keluar", amountOf: ({ spending }) => spending, hasDetails: true },
  { label: "= Sisa", amountOf: ({ income, spending }) => income - spending, isResult: true },
];

// Uang masuk minus uang keluar of Uang Tunai and Rek. Penjualan, as one side
// ("sheet" or "pos") has them. flows: see salesFlows; onDetails: opens what the
// uang keluar went to.
export default function RemainderCard({ title, side, flows, onDetails }) {
  const columns = flows.map(({ name, income, spending }) => ({ name, income: income[side], spending: spending[side] }));
  return (
    <div className="rounded-lg border border-[#333] bg-[#1f1f1f] p-3 sm:p-4">
      <table aria-label={`Sisa uang di ${title}`} className="w-full text-right text-xs tabular-nums sm:text-sm">
        <thead className="text-[#ababab]">
          <tr>
            <th scope="col" className="pb-2 text-left font-bold text-[#d6c7ae]">{title}</th>
            {columns.map(({ name }) => (
              <th key={name} scope="col" className="pb-2 pl-2 align-bottom font-semibold">{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map(({ label, amountOf, isResult, hasDetails }) => (
            <tr key={label} className={isResult ? "border-t border-[#444] font-bold" : ""}>
              <th scope="row" className={`whitespace-nowrap py-1.5 text-left ${isResult ? "" : "font-normal text-[#ababab]"}`}>
                {label}
                {hasDetails && (
                  <button
                    type="button"
                    aria-label={`Rincian uang keluar di ${title}`}
                    onClick={onDetails}
                    className="block text-xs font-semibold text-[#d6c7ae] underline underline-offset-2 hover:text-[#f5f5f5] sm:ml-2 sm:inline"
                  >
                    Rincian
                  </button>
                )}
              </th>
              {columns.map((column) => {
                const amount = amountOf(column);
                return (
                  <td key={column.name} className={`whitespace-nowrap py-1.5 pl-2 ${amount < 0 ? "text-red-400" : ""}`}>
                    <Rupiah value={amount} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
