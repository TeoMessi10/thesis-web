"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import AskAiAction from "@/components/AskAiAction";
import { fmtPct, fmtPrice } from "@/lib/format";
import { filterRows, sortRows, type MarketRow, type Sort, type SortKey } from "@/lib/market-table";
import type { StockQuoteSnapshot } from "@/lib/stock-quote";
import type { CompanyListItem } from "@/lib/types";

/* Frågar bara vår egen server, som själv avgör när Yahoo ska anropas. */
const POLL_MS = 5 * 60_000;

const CHANGES = [
  { key: "pct_1d", short: "Idag", label: "Idag (%)" },
  { key: "pct_1m", short: "1 månad", label: "1 månad (%)" },
  { key: "pct_1y", short: "1 år", label: "1 år (%)" },
] as const;
const COLUMNS: { key: SortKey; short: string; label: string }[] = [
  { key: "name", short: "Namn", label: "Bolag / Ticker" },
  { key: "price", short: "Pris", label: "Pris (SEK)" },
  ...CHANGES,
];

const FIELD =
  "rounded-full border border-hair-2 bg-ink-2 px-5 py-2.5 text-[16px] text-ivory outline-none transition-colors duration-300 placeholder:text-mute focus:border-verm min-[641px]:text-[14px]";
const HEAD = "whitespace-nowrap px-4 py-4 font-mono text-[10px] font-medium uppercase tracking-[.14em]";

/** T.ex. "30 december 2026 kl. 17:30", alltid svensk tid. */
function fmtTimestamp(iso: string): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")} kl. ${get("hour")}:${get("minute")}`;
}

function Change({ value }: { value: number | null | undefined }) {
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

function useSnapshot(initial: StockQuoteSnapshot): StockQuoteSnapshot {
  const [snapshot, setSnapshot] = useState(initial);

  useEffect(() => {
    const poll = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/omxs30-quotes", { cache: "no-store" });
        if (res.ok) setSnapshot(await res.json());
      } catch {
        // Nätverksfel: behåll kurserna som visas och försök igen nästa gång.
      }
    };
    const timer = setInterval(poll, POLL_MS);
    return () => clearInterval(timer);
  }, []);

  return snapshot;
}

function StatusLine({ snapshot }: { snapshot: StockQuoteSnapshot }) {
  const { marketOpen, updatedAt, quotes } = snapshot;
  if (!updatedAt) {
    return (
      <p role="status" className="text-[13px] text-brass">
        Kurserna kunde inte hämtas just nu. Ladda om sidan om en stund.
      </p>
    );
  }
  const delayed = Object.values(quotes).some((q) => q.source === "yahoo");
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-mute">
      <span className="inline-flex items-center gap-2 text-ivory-2">
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${marketOpen ? "bg-sage" : "bg-mute"}`} />
        {marketOpen ? "Börsen öppen" : "Börsen stängd"}
      </span>
      <span>
        Senast uppdaterad <time dateTime={updatedAt}>{fmtTimestamp(updatedAt)}</time>
      </span>
      {delayed && <span>Fördröjd ca 15 min</span>}
    </p>
  );
}

function Row({ company, quote }: MarketRow) {
  return (
    <tr className="border-t border-hair transition-colors duration-200 hover:bg-[rgba(242,234,219,.025)] max-[900px]:grid max-[900px]:grid-cols-3 max-[900px]:gap-y-4 max-[900px]:px-5 max-[900px]:py-5 max-[900px]:first:border-t-0">
      <th
        scope="row"
        className="py-4 pl-7 pr-4 text-left font-normal max-[900px]:col-span-2 max-[900px]:p-0 max-[900px]:pr-3"
      >
        <Link
          href={`/${company.ticker}`}
          className="font-serif text-[17px] font-bold leading-[1.25] transition-colors duration-300 hover:text-verm"
        >
          {company.name}
        </Link>
        <span className="mt-0.5 block text-[11.5px] text-mute">
          <span className="font-mono text-ivory-2">{company.ticker}</span>
          {company.sector && ` · ${company.sector}`}
        </span>
      </th>
      <td className="px-4 py-4 text-right font-mono text-[15px] font-bold tabular-nums text-ivory max-[900px]:p-0">
        {quote ? fmtPrice(quote.price) : <span className="font-normal text-mute">—</span>}
        <span aria-hidden="true" className="hidden text-[10px] font-normal text-mute max-[900px]:block">
          SEK
        </span>
      </td>
      {CHANGES.map(({ key, short }) => (
        <td
          key={key}
          className="whitespace-nowrap px-4 py-4 text-right font-mono text-[14px] tabular-nums max-[900px]:p-0 max-[900px]:text-left max-[900px]:text-[13.5px]"
        >
          <span className="mb-0.5 hidden font-sans text-[11px] text-mute max-[900px]:block">{short}</span>
          <Change value={quote?.[key]} />
        </td>
      ))}
      <td className="py-4 pl-4 pr-7 text-right max-[900px]:col-span-3 max-[900px]:p-0 max-[900px]:text-left">
        <AskAiAction company={company} />
      </td>
    </tr>
  );
}

export default function MarketTable({
  companies,
  initial,
}: {
  companies: CompanyListItem[];
  initial: StockQuoteSnapshot;
}) {
  const snapshot = useSnapshot(initial);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "name", descending: false });

  const rows = useMemo(() => {
    const all = companies.map((company) => ({ company, quote: snapshot.quotes[company.ticker] }));
    return sortRows(filterRows(all, search), sort);
  }, [companies, snapshot, search, sort]);

  /* Namn börjar på A, siffror på det högsta värdet. */
  const sortBy = (key: SortKey) =>
    setSort((s) => ({ key, descending: s.key === key ? !s.descending : key !== "name" }));

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <StatusLine snapshot={snapshot} />
        <div className="flex gap-3 max-[900px]:w-full">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Sök bolag, ticker eller sektor"
            aria-label="Sök bolag, ticker eller sektor"
            className={`${FIELD} w-[280px] max-[900px]:w-auto max-[900px]:min-w-0 max-[900px]:flex-1`}
          />
          {/* Kolumnrubrikerna är dolda på små skärmar, så sorteringen får en egen lista. */}
          <select
            value={`${sort.key}:${sort.descending}`}
            onChange={(e) => {
              const [key, descending] = e.target.value.split(":");
              setSort({ key: key as SortKey, descending: descending === "true" });
            }}
            aria-label="Sortera"
            className={`${FIELD} hidden max-w-[150px] max-[900px]:block`}
          >
            {COLUMNS.flatMap(({ key, short }) => [
              <option key={`${key}-first`} value={`${key}:${key !== "name"}`}>
                {short} {key === "name" ? "A–Ö" : "↓"}
              </option>,
              <option key={`${key}-second`} value={`${key}:${key === "name"}`}>
                {short} {key === "name" ? "Ö–A" : "↑"}
              </option>,
            ])}
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-[18px] border border-hair bg-[rgba(242,234,219,.018)]">
        <table className="w-full border-collapse max-[900px]:block">
          <caption className="sr-only">Kurser och utveckling för aktierna i OMXS30</caption>
          <thead className="max-[900px]:hidden">
            <tr>
              {COLUMNS.map(({ key, label }) => {
                const active = sort.key === key;
                return (
                  <th
                    key={key}
                    scope="col"
                    aria-sort={active ? (sort.descending ? "descending" : "ascending") : undefined}
                    className={`${HEAD} ${key === "name" ? "pl-7 text-left" : "text-right"}`}
                  >
                    <button
                      type="button"
                      onClick={() => sortBy(key)}
                      className={`cursor-pointer uppercase tracking-[inherit] transition-colors duration-300 hover:text-ivory ${active ? "text-ivory" : "text-mute"}`}
                    >
                      {label}
                      <span aria-hidden="true" className={`ml-1.5 inline-block w-2 ${active ? "text-verm" : "opacity-40"}`}>
                        {active ? (sort.descending ? "↓" : "↑") : "↕"}
                      </span>
                    </button>
                  </th>
                );
              })}
              <th scope="col" className={HEAD}>
                <span className="sr-only">Fråga AI:n</span>
              </th>
            </tr>
          </thead>
          <tbody className="max-[900px]:block">
            {rows.map((row) => (
              <Row key={row.company.ticker} {...row} />
            ))}
            {rows.length === 0 && (
              <tr className="border-t border-hair max-[900px]:block max-[900px]:border-t-0">
                <td colSpan={COLUMNS.length + 1} className="px-7 py-14 text-center text-[14px] text-mute max-[900px]:block">
                  Inget OMXS30-bolag matchar ”{search.trim()}”.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
