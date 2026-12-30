import { resolveQuery } from "./companies.ts";
import type { StockQuote } from "./stock-quote.ts";
import type { CompanyListItem } from "./types.ts";

/* Sökning och sortering för Marknad-tabellen. */

export interface MarketRow {
  company: CompanyListItem;
  quote: StockQuote | undefined;
}

export type SortKey = "name" | "price" | "pct_1d" | "pct_1m" | "pct_1y";
export interface Sort {
  key: SortKey;
  descending: boolean;
}

/** Sorterar utan att ändra `rows`. Rader utan värde hamnar alltid sist. */
export function sortRows(rows: MarketRow[], { key, descending }: Sort): MarketRow[] {
  const direction = descending ? -1 : 1;
  const byName = (a: MarketRow, b: MarketRow) => a.company.name.localeCompare(b.company.name, "sv");
  if (key === "name") return rows.toSorted((a, b) => direction * byName(a, b));

  return rows.toSorted((a, b) => {
    const x = a.quote?.[key] ?? null;
    const y = b.quote?.[key] ?? null;
    if (x === null || y === null) return Number(x === null) - Number(y === null) || byName(a, b);
    return direction * (x - y) || byName(a, b);
  });
}

/** Söker i namn, ticker och sektor. Förstår även alias som "hm" och "astra". */
export function filterRows(rows: MarketRow[], search: string): MarketRow[] {
  const needle = search.trim().toLowerCase();
  if (!needle) return rows;
  const resolved = resolveQuery(needle);
  const alias = resolved.status === "match" ? resolved.ticker : null;
  return rows.filter(
    ({ company: { name, ticker, sector } }) =>
      ticker === alias || `${name} ${ticker} ${sector ?? ""}`.toLowerCase().includes(needle),
  );
}
