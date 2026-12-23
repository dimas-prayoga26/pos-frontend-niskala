import { formatDayMonthYear } from "../../../../shared/lib/dates";
import { currency, quantityDisplay, signedCurrency } from "../../utils/format";
import { deletedLineLabel, notaFooterLines, notaNumbers, packedQuantityLabel, unitPriceLabel } from "../../utils/shopping";

const actionClass = "block w-full rounded-md border px-3 py-1.5 text-xs font-semibold";

// The "Per Nota" history, laid out like the nota itself: the toko as a heading
// (tanggal, nomor, pembuat, catatan, bukti), each barang on its own row
// (sumber pembayaran, qty, harga, jumlah), then ongkir, diskon and PPN, and the
// Grand Total under Jumlah. TOTAL PENGELUARAN closes the table: the Grand
// Total of every nota of the tab, period (periodText) and search, on all pages
// (notaCount of them). The tab names the kategori, so there is no Kategori
// column, except on Semua (showCategory), where a struk (belanjaStruk) may hold
// the nota of both kinds: each line then has its kategori, its own units
// (item.showUnits) and opens its own nota (item.part).
// Clicking a nota opens its Detail Struk (what was bought on it, line by line).
// onOpenReceipts(purchaseId, kindKey) opens the bukti. Admins have an Aksi
// column: Ubah (onEditNota) and Hapus (onDeleteNota) of the whole nota.
const PurchaseNotaTable = ({
  notas,
  notaCount = notas.length,
  countLabel = "nota",
  totalSpending,
  periodText = "",
  onOpenNota,
  onOpenReceipts,
  onEditNota,
  onDeleteNota,
  isAdmin,
  showUnits = true,
  showCategory = false,
}) => {
  // Barang Lainnya (showUnits false) are counted per piece.
  const unitsOf = (item) => item.showUnits ?? showUnits;
  const quantityOf = (item) =>
    unitsOf(item)
      ? packedQuantityLabel(item.quantity, item.unit, item.packSize, item.packUnit)
      : quantityDisplay(item.quantity, "");
  // A line of a struk opens its own nota, not the struk's first.
  const openLine = (item) => (event) => {
    if (!item.part) return;
    event.stopPropagation();
    onOpenNota(item.part);
  };

  // Barang, and Kategori beside it: rows without a kategori (ongkir, diskon,
  // PPN) span both.
  const nameSpan = showCategory ? 2 : 1;

  return (
    <div className="overflow-x-auto rounded-lg border border-[#444]">
      <table className="w-full text-left text-sm">
        <thead className="bg-[#202020] text-[#ababab]">
          <tr>
            <th className="p-3">Barang</th>
            {showCategory && <th className="p-3">Kategori</th>}
            <th className="p-3 text-center">Sumber Pembayaran</th>
            <th className="p-3 text-right">{showUnits ? "Gramasi" : "Qty"}</th>
            <th className="p-3 text-right">{showUnits ? "Harga Satuan" : "Harga"}</th>
            <th className="p-3 text-right">Jumlah</th>
            {isAdmin && <th className="p-3 text-center">Aksi</th>}
          </tr>
        </thead>
        {notas.map((nota) => {
          const extras = notaFooterLines(nota);
          const numbers = notaNumbers(nota);
          const receiptsOf = nota.receiptsPart || nota;
          // Lines deleted after posting stay listed, struck through and out of the total.
          const deletedItems = nota.deletedItems || [];
          const rowCount = Math.max(nota.items.length + deletedItems.length, 1) + extras.length;
          // One merged cell for the whole nota, centered in both directions and
          // framed like a spreadsheet merge. Its own background (the card's)
          // keeps the hover of the first barang row, which owns the cell, from
          // lighting up the whole span.
          const sourceCell = (
            <td
              rowSpan={rowCount}
              className="border-x border-[#333] bg-[#1f1f1f] p-3 text-center align-middle font-semibold transition-colors group-hover:bg-[#262626]"
            >
              {nota.paymentMethod}
            </td>
          );
          // Beside the whole nota, its Total row too. A click here is not a
          // click on the nota.
          const actionCell = isAdmin && (
            <td
              rowSpan={rowCount + 1}
              className="cursor-default border-l border-[#333] bg-[#1f1f1f] p-3 align-middle"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mx-auto flex w-20 flex-col gap-2">
                <button
                  type="button"
                  aria-label={`Ubah nota ${numbers}`}
                  onClick={() => onEditNota(nota)}
                  className={`${actionClass} border-[#a79981]/40 text-[#d6c7ae] hover:bg-[#a79981]/10`}
                >
                  Ubah
                </button>
                <button
                  type="button"
                  aria-label={`Hapus nota ${numbers}`}
                  onClick={() => onDeleteNota(nota)}
                  className={`${actionClass} border-red-400/40 text-red-300 hover:bg-red-500/10`}
                >
                  Hapus
                </button>
              </div>
            </td>
          );

          return (
            // A click anywhere on the nota opens its Detail Struk; the toko and
            // barang names are its buttons for the keyboard (the click reaches
            // the nota). The whole nota lights up on hover.
            <tbody
              key={nota.key ?? nota.id}
              aria-label={`Nota ${numbers} ${nota.supplierName}`}
              className="group cursor-pointer border-t-2 border-[#444]"
              onClick={() => onOpenNota(nota)}
            >
              <tr className="bg-[#1b1b1b]">
                <td colSpan={nameSpan + (isAdmin ? 5 : 4)} className="p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <button type="button" className="text-left text-base font-bold hover:underline">
                        {nota.supplierName}
                      </button>
                      <span className="ml-2 text-xs text-[#ababab]">
                        {formatDayMonthYear(nota.date)} · Nota {numbers}
                        {nota.createdBy && ` · Dibuat ${nota.createdBy}`}
                        {nota.postedBy && ` · Diposting ${nota.postedBy}`}
                      </span>
                      {nota.note && <p className="mt-1 text-xs text-[#ababab]">Catatan: {nota.note}</p>}
                    </div>
                    {(isAdmin || nota.attachments.length > 0) && (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenReceipts(receiptsOf.id, receiptsOf.kind);
                        }}
                        className="rounded-md border border-[#a79981]/40 px-3 py-1 text-xs font-semibold text-[#d6c7ae] hover:bg-[#a79981]/10"
                      >
                        {nota.attachments.length ? `Bukti (${nota.attachments.length})` : "+ Bukti"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
              {nota.items.map((item, index) => (
                <tr
                  key={`${item.part?.kind ?? ""}${item.id}`}
                  onClick={openLine(item)}
                  className="border-t border-[#333] transition-colors group-hover:bg-[#262626]"
                >
                  <td className="p-3 pl-6">
                    <button type="button" className="text-left hover:underline">
                      {item.itemName}
                    </button>
                    {item.merkName && <span className="ml-2 text-xs text-[#ababab]">{item.merkName}</span>}
                    {item.note && <p className="mt-0.5 text-xs italic text-[#ababab]">{item.note}</p>}
                  </td>
                  {showCategory && <td className="whitespace-nowrap p-3 text-[#ababab]">{item.category || "-"}</td>}
                  {index === 0 && sourceCell}
                  <td className="whitespace-nowrap p-3 text-right">{quantityOf(item)}</td>
                  <td className="whitespace-nowrap p-3 text-right">{unitPriceLabel(item)}</td>
                  <td className="whitespace-nowrap p-3 text-right">{currency(item.total)}</td>
                  {index === 0 && actionCell}
                </tr>
              ))}
              {deletedItems.map((item, index) => (
                <tr
                  key={`deleted-${item.part?.kind ?? ""}${item.id}`}
                  onClick={openLine(item)}
                  className="border-t border-[#333] text-[#8a8a8a] transition-colors group-hover:bg-[#262626]"
                >
                  <td className="p-3 pl-6">
                    <span className="line-through">{item.itemName}</span>
                    <span className="ml-2 text-xs text-red-300">{deletedLineLabel(item)}</span>
                  </td>
                  {showCategory && <td className="whitespace-nowrap p-3 line-through">{item.category || "-"}</td>}
                  {!nota.items.length && index === 0 && sourceCell}
                  <td className="whitespace-nowrap p-3 text-right line-through">{quantityOf(item)}</td>
                  <td className="whitespace-nowrap p-3 text-right line-through">{unitPriceLabel(item)}</td>
                  <td className="whitespace-nowrap p-3 text-right line-through">{currency(item.total)}</td>
                  {!nota.items.length && index === 0 && actionCell}
                </tr>
              ))}
              {!nota.items.length && !deletedItems.length && (
                <tr className="border-t border-[#333] transition-colors group-hover:bg-[#262626]">
                  <td colSpan={nameSpan} className="p-3 pl-6 text-[#ababab]">Semua barang nota ini sudah dihapus.</td>
                  {sourceCell}
                  <td colSpan={3} />
                  {actionCell}
                </tr>
              )}
              {extras.map((line) => (
                <tr key={line.key} className="border-t border-[#333] text-[#ababab] transition-colors group-hover:bg-[#262626]">
                  <td colSpan={nameSpan} className="p-3 pl-6">{line.label}</td>
                  <td className="whitespace-nowrap p-3 text-right">{line.quantity ?? ""}</td>
                  <td className="whitespace-nowrap p-3 text-right">{line.price == null ? "" : currency(line.price)}</td>
                  <td className={`whitespace-nowrap p-3 text-right ${line.amount < 0 ? "text-green-400" : ""}`.trim()}>
                    {signedCurrency(line.amount)}
                  </td>
                </tr>
              ))}
              <tr className="border-t border-[#444] transition-colors group-hover:bg-[#262626]">
                <td colSpan={nameSpan + 3} className="p-3 text-right text-[#ababab]">
                  Total
                </td>
                <td className="whitespace-nowrap p-3 text-right text-base font-bold">{currency(nota.total)}</td>
              </tr>
            </tbody>
          );
        })}
        {totalSpending != null && (
          <tfoot className="border-t-2 border-[#a79981]/60 bg-[#202020]">
            <tr>
              <td colSpan={nameSpan + 3} className="p-3">
                <strong className="text-base tracking-wide">TOTAL PENGELUARAN</strong>
                <span className="ml-2 text-xs text-[#ababab]">
                  {notaCount} {countLabel}{periodText && ` · ${periodText}`}
                </span>
              </td>
              <td className="whitespace-nowrap p-3 text-right text-lg font-bold text-[#f6d365]" data-testid="total-spending">
                {currency(totalSpending)}
              </td>
              {isAdmin && <td />}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
};

export default PurchaseNotaTable;
