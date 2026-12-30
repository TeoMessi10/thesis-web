import { fmtPct, fmtPrice } from "@/lib/format";

/** Kursutveckling i procent: grön uppåt, röd nedåt, "—" när värdet saknas. */
export default function PriceChange({ value }: { value: number | null | undefined }) {
  if (value === null || value === undefined) {
    return (
      <span className="text-mute" title="Kurshistorik saknas">
        —
      </span>
    );
  }
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return <span className="text-ivory-2">{fmtPrice(0)}%</span>;
  return <span className={rounded > 0 ? "text-sage" : "text-verm"}>{fmtPct(rounded)}</span>;
}
