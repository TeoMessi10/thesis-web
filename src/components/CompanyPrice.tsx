import PriceChange from "@/components/PriceChange";
import { fmtPrice, fmtTimestamp } from "@/lib/format";
import { getOmxs30Snapshot } from "@/lib/market";

const ML = "font-mono text-[11px] font-medium uppercase tracking-[.2em]";

const CHANGES = [
  { key: "pct_1d", label: "Idag" },
  { key: "pct_1m", label: "1 månad" },
  { key: "pct_1y", label: "1 år" },
] as const;

/** Kurs och utveckling i bolagssidans huvud. Samma kurser som på Bolag och Marknad. */
export default async function CompanyPrice({ ticker }: { ticker: string }) {
  const { quotes } = await getOmxs30Snapshot();
  const quote = quotes[ticker];
  if (!quote) return <p className="text-[13px] text-mute">Kursen är inte tillgänglig just nu.</p>;

  return (
    <div className="text-right max-[640px]:text-left">
      <div className="font-serif text-[clamp(40px,5.4vw,64px)] font-extrabold leading-none tracking-[-.015em] tabular-nums">
        {fmtPrice(quote.price)}
        <span className={`${ML} ml-3 text-mute`}>{quote.currency}</span>
      </div>
      <dl className="mt-4 flex justify-end gap-7 max-[640px]:justify-start">
        {CHANGES.map(({ key, label }) => (
          <div key={key}>
            <dt className="text-[11.5px] text-mute">{label}</dt>
            <dd className="font-mono text-[14px] tabular-nums">
              <PriceChange value={quote[key]} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[11.5px] text-mute">
        {quote.market_time && (
          <>
            Senaste avslut <time dateTime={quote.market_time}>{fmtTimestamp(quote.market_time)}</time>
          </>
        )}
        {quote.source === "yahoo" && " · fördröjd ca 15 min"}
      </p>
    </div>
  );
}
