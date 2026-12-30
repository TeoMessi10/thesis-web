/* Kurser för Marknad-sidan: typer, leverantörsgränssnitt och procentberäkning.
   Fri från server-beroenden så att klientkomponenter kan importera härifrån. */

/** En rad i Supabase-tabellen `stock_quotes`. Fälten är null när historik saknas. */
export interface StockQuote {
  ticker: string;
  price: number;
  change_1d: number | null;
  pct_1d: number | null;
  pct_1m: number | null;
  pct_1y: number | null;
  prev_close: number | null;
  close_1m: number | null;
  close_1y: number | null;
  currency: string;
  market_time: string | null; // senaste avslut, ISO
  fetched_at: string; // ISO
  source: string;
}

/** Det leverantören lämnar. Tjänsten lägger på `fetched_at` och `source`. */
export type ProviderQuote = Omit<StockQuote, "fetched_at" | "source">;

/** Byt kurskälla genom att implementera det här gränssnittet (t.ex. för EODHD). */
export interface QuoteProvider {
  source: string;
  /** Kastar fel eller ger null när kursen inte kan hämtas. */
  fetchQuote(ticker: string): Promise<ProviderQuote | null>;
}

/** Det servern skickar till Marknad-tabellen. */
export interface StockQuoteSnapshot {
  quotes: Record<string, StockQuote>;
  marketOpen: boolean;
  updatedAt: string | null; // senaste hämtning, null när kurser saknas helt
}

export interface DailyClose {
  date: string; // YYYY-MM-DD, Stockholm
  close: number | null;
}

/** Procentuell förändring, eller null när referenskursen saknas. */
export function pctChange(price: number, reference: number | null): number | null {
  return reference === null || reference <= 0 ? null : (price / reference - 1) * 100;
}

/** Samma dag `months` månader tidigare. Den 31:a blir månadens sista dag när den saknas. */
export function monthsBefore(date: string, months: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** Senaste stängningskurs på eller före datumet. */
export function closeOnOrBefore(closes: DailyClose[], date: string): number | null {
  return closes.findLast((c) => c.close !== null && c.date <= date)?.close ?? null;
}
