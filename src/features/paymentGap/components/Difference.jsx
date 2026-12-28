import { formatSaldo } from "../../../shared/lib/format";
import Rupiah from "./Rupiah";

// Selisih: "Cocok" when the real figure is the POS one, else how far off it
// is; "-" while no real figure is typed.
export default function Difference({ value, isInTable = false }) {
  if (value === null || value === undefined) return <span className="text-[#777]">-</span>;
  if (!Math.round(value)) return <span className="font-semibold text-green-400">Cocok</span>;
  return (
    <span className="font-semibold text-[#f6b100]">
      {value > 0 ? "+" : ""}
      {isInTable ? <Rupiah value={value} /> : formatSaldo(value)}
    </span>
  );
}
