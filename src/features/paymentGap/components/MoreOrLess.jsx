import { FiArrowDown, FiArrowUp } from "react-icons/fi";
import Difference from "./Difference";
import Rupiah from "./Rupiah";

// How far the POS is off the sheet, with an arrow instead of a sign: a minus
// there reads as money that went out.
export default function MoreOrLess({ value }) {
  if (!value) return <Difference value={value} />;
  const Arrow = value > 0 ? FiArrowUp : FiArrowDown;
  return (
    <span className="inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-[#f6b100]">
      <Arrow aria-hidden="true" className="shrink-0" />
      <span className="sr-only">{value > 0 ? "lebih" : "kurang"} </span>
      <span><Rupiah value={Math.abs(value)} /></span>
    </span>
  );
}
