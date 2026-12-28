import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { enqueueSnackbar } from "notistack";
import { formatNominalInput, formatSaldo, normalizeNominalInput } from "../../../shared/lib/format";
import OptionalTag from "../../../shared/ui/OptionalTag";
import { updatePaymentSourceActuals } from "../api";
import {
  changesOf,
  formatMonth,
  isSame,
  previewMonth,
  spendingLines,
  toInput,
} from "../utils/paymentGap";
import Difference from "./Difference";
import GapReasons from "./GapReasons";
import SheetFigure from "./SheetFigure";

const inputClass =
  "w-full min-w-0 rounded-lg border border-[#444] bg-[#262626] px-3 py-2 text-right text-sm tabular-nums text-[#f5f5f5] outline-none focus:border-[#a79981] disabled:opacity-60";
const saldoClass = (value) => (value < 0 ? "text-red-400" : "text-[#f5f5f5]");

// One rekening in one month: pemasukan per channel next to what was really
// received, pengeluaran per kategori, and the real saldo at the end of it; with
// the figures of the Google Sheet under them once Claude read it.
const PaymentGapDialog = ({ source, row, sources, onClose }) => {
  const queryClient = useQueryClient();
  // Money of no known rekening can only be looked at.
  const canEdit = source.id !== null;
  const [form, setForm] = useState(() => ({
    income: Object.fromEntries(row.income.map((line) => [line.key, toInput(line.actual)])),
    balance: toInput(row.actualBalance),
  }));
  const preview = previewMonth(row, form);
  const changes = changesOf(row, form);
  const spending = spendingLines(row);
  const [isAskingWhy, setIsAskingWhy] = useState(false);
  const isOff = row.sheet && spending.some((line) => !isSame(line.amount, line.sheet));

  const save = useMutation({
    mutationFn: updatePaymentSourceActuals,
    onSuccess: async () => {
      enqueueSnackbar(`${source.name} ${formatMonth(row.month)} tersimpan.`, { variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["payment-gap"] });
      onClose();
    },
    onError: (error) => enqueueSnackbar(error?.response?.data?.message || "Gagal menyimpan.", { variant: "error" }),
  });

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !save.isPending) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, save.isPending]);

  const submit = (event) => {
    event.preventDefault();
    if (save.isPending || !changes) return;
    save.mutate({ id: source.id, month: row.month, ...changes });
  };

  return (
    <div
      className="fixed inset-0 z-[100] overflow-y-auto bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-gap-title"
    >
      <div className="flex min-h-full items-center justify-center p-3">
        <form onSubmit={submit} className="w-full max-w-xl rounded-xl bg-[#1f1f1f] p-5 text-[#f5f5f5] shadow-xl">
          <h2 id="payment-gap-title" className="border-b border-[#333] pb-3 text-lg font-bold">
            {source.name} · {formatMonth(row.month)}
          </h2>

          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-xs text-[#ababab]">
              <tr>
                <th scope="col" className="pb-2 text-sm font-semibold text-[#f5f5f5]">Pemasukan</th>
                <th scope="col" className="pb-2 pl-2 text-right font-semibold">Di POS</th>
                {canEdit && (
                  <th scope="col" className="w-36 pb-2 pl-3 text-right font-semibold sm:w-40">
                    Uang masuk asli <OptionalTag />
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {row.income.map((line) => (
                <tr key={line.key} className="border-t border-[#333]">
                  <th scope="row" className="py-2 font-normal">{line.label}</th>
                  <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums text-[#ababab]">
                    {formatSaldo(line.counted)}
                    <SheetFigure value={row.sheet?.income[line.key]} pos={line.counted} />
                  </td>
                  {canEdit && (
                    <td className="py-2 pl-3">
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label={`Uang masuk asli ${line.label}`}
                        className={inputClass}
                        value={formatNominalInput(form.income[line.key])}
                        onChange={(event) => {
                          const value = normalizeNominalInput(event.target.value);
                          setForm((current) => ({ ...current, income: { ...current.income, [line.key]: value } }));
                        }}
                        disabled={save.isPending}
                      />
                    </td>
                  )}
                </tr>
              ))}
              {row.sheet?.income.lainnya > 0 && (
                <tr className="border-t border-[#333]">
                  <th scope="row" className="py-2 font-normal">Lainnya</th>
                  <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums">
                    <SheetFigure value={row.sheet.income.lainnya} pos={0} />
                  </td>
                </tr>
              )}
              <tr className="border-t border-[#444] font-semibold">
                <th scope="row" className="py-2">Total Pemasukan</th>
                <td colSpan={canEdit ? 2 : 1} className="py-2 text-right tabular-nums">
                  {formatSaldo(preview.incomeTotal)}
                  <SheetFigure value={row.sheet?.incomeTotal} pos={preview.incomeTotal} />
                </td>
              </tr>
            </tbody>
          </table>
          <h3 className="mt-4 text-sm font-semibold">Pengeluaran</h3>
          <dl className="mt-2 text-sm">
            {spending.map((line) => (
              <div key={line.label} className="flex justify-between gap-3 border-t border-[#333] py-2">
                <dt>{line.label}</dt>
                <dd className="text-right tabular-nums text-[#ababab]">
                  {formatSaldo(line.amount)}
                  <SheetFigure value={line.sheet} pos={line.amount} />
                </dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-[#444] py-2 font-semibold">
              <dt>Total Pengeluaran</dt>
              <dd className="text-right tabular-nums">
                {formatSaldo(row.spendingTotal)}
                <SheetFigure value={row.sheet?.spendingTotal} pos={row.spendingTotal} />
              </dd>
            </div>
          </dl>
          {isOff && (
            <div className="mt-1 text-sm">
              <button
                type="button"
                aria-expanded={isAskingWhy}
                onClick={() => setIsAskingWhy((current) => !current)}
                className="rounded-lg border border-[#a79981]/60 px-3 py-1.5 text-xs font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10"
              >
                Kenapa beda dengan sheet?
              </button>
              {isAskingWhy && (
                <div className="mt-3 max-h-96 overflow-y-auto pr-1 [scrollbar-color:#555_transparent] [scrollbar-width:thin]">
                  <GapReasons
                    month={row.month}
                    scope={{ type: "spending", source: source.id }}
                    isNarrow
                    figure={{ sheet: row.sheet.spendingTotal, pos: row.spendingTotal }}
                    sources={sources}
                  />
                </div>
              )}
            </div>
          )}

          <dl className="mt-3 space-y-2 rounded-lg bg-[#262626] p-3 text-sm">
            <div className="flex justify-between gap-3 font-bold">
              <dt>Gap bulan ini</dt>
              <dd className={`text-right tabular-nums ${saldoClass(preview.gap)}`}>
                {formatSaldo(preview.gap)}
                <SheetFigure value={row.sheet?.gap} pos={preview.gap} />
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#ababab]">Saldo seharusnya</dt>
              <dd className={`tabular-nums ${saldoClass(preview.expectedBalance)}`}>{formatSaldo(preview.expectedBalance)}</dd>
            </div>
            {canEdit && (
              <>
                <div className="flex items-center justify-between gap-3">
                  <dt>
                    <label htmlFor="payment-gap-balance" className="text-[#ababab]">
                      Saldo asli <OptionalTag />
                    </label>
                  </dt>
                  <dd className="w-36 sm:w-40">
                    <input
                      id="payment-gap-balance"
                      type="text"
                      inputMode="numeric"
                      className={`${inputClass} !bg-[#1f1f1f]`}
                      value={formatNominalInput(form.balance)}
                      onChange={(event) => {
                        const value = normalizeNominalInput(event.target.value);
                        setForm((current) => ({ ...current, balance: value }));
                      }}
                      disabled={save.isPending}
                    />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[#ababab]">Selisih</dt>
                  <dd className="tabular-nums">
                    <Difference value={preview.difference} />
                  </dd>
                </div>
              </>
            )}
          </dl>

          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={save.isPending}
              className="rounded-lg px-4 py-2 text-sm font-semibold hover:bg-[#333] disabled:opacity-60"
            >
              {canEdit ? "Batal" : "Tutup"}
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={save.isPending || !changes}
                className="rounded-lg bg-[#a79981] px-4 py-2 text-sm font-bold text-[#101010] disabled:opacity-60"
              >
                {save.isPending ? "Menyimpan..." : "Simpan"}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};

export default PaymentGapDialog;
