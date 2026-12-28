import { formatSaldo } from "../../../shared/lib/format";
import { isSame } from "../utils/paymentGap";

// Under a POS figure: what the Google Sheet says, orange when it differs.
// Nothing while the sheet says nothing about it.
export default function SheetFigure({ value, pos }) {
  if (value === null || value === undefined) return null;
  return (
    <span className={`block text-xs font-normal ${isSame(value, pos) ? "text-[#ababab]" : "text-[#f6b100]"}`}>
      Sheet {formatSaldo(value)}
    </span>
  );
}
