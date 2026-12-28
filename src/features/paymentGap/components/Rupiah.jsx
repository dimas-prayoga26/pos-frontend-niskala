import { formatSaldo } from "../../../shared/lib/format";

// A figure in a table: without "Rp" on a phone, so every column fits.
export default function Rupiah({ value }) {
  const [sign, digits] = formatSaldo(value).split("Rp ");
  return (
    <>
      {sign}
      <span className="hidden sm:inline">Rp </span>
      {digits}
    </>
  );
}
