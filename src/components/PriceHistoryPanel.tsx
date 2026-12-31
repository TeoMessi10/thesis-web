"use client";

import { useState } from "react";
import PriceChart from "@/components/PriceChart";
import { DEFAULT_PERIOD, fmtRange, PERIODS, type Period, type PriceHistory } from "@/lib/price-history";
import { buildChart } from "@/lib/quote-chart";

type Loaded = PriceHistory | "loading" | "missing";

async function loadHistory(ticker: string, period: Period): Promise<PriceHistory | null> {
  try {
    const res = await fetch(`/api/price-history?${new URLSearchParams({ ticker, period })}`, { cache: "no-store" });
    return res.ok ? (await res.json()).history : null;
  } catch {
    return null;
  }
}

/** Kursgraf med valbar period. Startperioden kommer från servern, övriga hämtas vid klick. */
export default function PriceHistoryPanel({
  ticker,
  name,
  initial,
}: {
  ticker: string;
  name: string;
  /** Historik för DEFAULT_PERIOD. */
  initial: PriceHistory | null;
}) {
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD);
  const [loaded, setLoaded] = useState<Partial<Record<Period, Loaded>>>({ [DEFAULT_PERIOD]: initial ?? "missing" });

  const history = loaded[period];
  const label = PERIODS.find((p) => p.key === period)?.label;

  async function select(next: Period) {
    setPeriod(next);
    /* Ett nytt klick på en period utan data gör ett nytt försök. */
    if (loaded[next] && loaded[next] !== "missing") return;
    setLoaded((prev) => ({ ...prev, [next]: "loading" }));
    const result = await loadHistory(ticker, next);
    setLoaded((prev) => ({ ...prev, [next]: result ?? "missing" }));
  }

  return (
    <section
      aria-label="Kursgraf"
      className="rounded-[14px] border border-hair bg-[rgba(242,234,219,.018)] p-[22px]"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-y-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[.2em] text-mute">Pris · {label}</span>
        <div role="group" aria-label="Period" className="-mr-1.5 flex">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => select(p.key)}
              aria-label={p.label}
              aria-pressed={p.key === period}
              className={`cursor-pointer px-1.5 py-1 font-mono text-[10.5px] transition-colors duration-300 hover:text-ivory ${
                p.key === period ? "text-verm" : "text-mute"
              }`}
            >
              {p.key}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite">
        {history && typeof history === "object" ? (
          <>
            {/* Ny nyckel per period: grafen ritar sin linje bara vid montering. */}
            <PriceChart key={period} ariaLabel={`${name}, prisutveckling ${label}`} {...buildChart(history.closes)} />
            <p className="mt-3 text-[11.5px] text-mute">{fmtRange(history)}</p>
          </>
        ) : (
          <p className="flex aspect-[520/230] items-center justify-center text-center text-[13px] text-mute">
            {history === "missing" ? "Kurshistorik saknas för perioden just nu." : "Hämtar kurshistorik…"}
          </p>
        )}
      </div>
    </section>
  );
}
