import { stockholmTime } from "./market-hours.ts";
import {
  closeOnOrBefore,
  monthsBefore,
  pctChange,
  type DailyClose,
  type ProviderQuote,
  type QuoteProvider,
} from "./stock-quote.ts";

const BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const TIMEOUT_MS = 8_000;
/* Hur långt efter ett referensdatum serien får börja: räcker för jul- och nyårshelgen. */
const MAX_GAP_DAYS = 10;

interface YahooChart {
  chart?: {
    result?:
      | {
          meta?: {
            currency?: string;
            regularMarketPrice?: number;
            regularMarketTime?: number;
            firstTradeDate?: number | null;
            chartPreviousClose?: number;
          };
          timestamp?: number[];
          indicators?: { quote?: { close?: (number | null)[] }[] };
        }[]
      | null;
  };
}

const usable = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;
const tradingDate = (epochSeconds: number) => stockholmTime(new Date(epochSeconds * 1000)).date;
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Räknar ut kurs och 1D/1M/1Y ur ett svar från Yahoos chart-endpoint (range=1y). */
export function parseYahooChart(ticker: string, body: unknown): ProviderQuote | null {
  const result = (body as YahooChart | null)?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta || !usable(meta.regularMarketPrice) || !meta.regularMarketTime) return null;

  const rawCloses = result?.indicators?.quote?.[0]?.close ?? [];
  const closes: DailyClose[] = (result?.timestamp ?? []).map((time, i) => {
    const close = rawCloses[i];
    return { date: tradingDate(time), close: usable(close) ? close : null };
  });

  const price = meta.regularMarketPrice;
  const today = tradingDate(meta.regularMarketTime);
  const firstDate = closes[0]?.date ?? today;
  const listedOn = meta.firstTradeDate ? tradingDate(meta.firstTradeDate) : firstDate;
  const closeBeforeSeries = usable(meta.chartPreviousClose) ? meta.chartPreviousClose : null;

  /* Saknar gårdagen kurs visar vi hellre inget än en förändring över två dagar. */
  const earlier = closes.filter((c) => c.date < today);
  const prevClose = earlier.length > 0 ? earlier[earlier.length - 1].close : closeBeforeSeries;

  /* Infaller referensdagen på en helg precis före seriens början är
     chartPreviousClose den rätta kursen, förutsatt att aktien var noterad då. */
  const closeAt = (date: string) => {
    if (firstDate <= date) return closeOnOrBefore(closes, date);
    return listedOn <= date && daysBetween(date, firstDate) <= MAX_GAP_DAYS ? closeBeforeSeries : null;
  };
  const close1m = closeAt(monthsBefore(today, 1));
  const close1y = closeAt(monthsBefore(today, 12));

  return {
    ticker,
    price,
    change_1d: prevClose === null ? null : price - prevClose,
    pct_1d: pctChange(price, prevClose),
    pct_1m: pctChange(price, close1m),
    pct_1y: pctChange(price, close1y),
    prev_close: prevClose,
    close_1m: close1m,
    close_1y: close1y,
    currency: meta.currency ?? "SEK",
    market_time: new Date(meta.regularMarketTime * 1000).toISOString(),
  };
}

/** Gratis och utan nyckel, ca 15 minuters fördröjning. */
export const yahooProvider: QuoteProvider = {
  source: "yahoo",
  async fetchQuote(ticker) {
    const res = await fetch(`${BASE}/${encodeURIComponent(ticker)}.ST?range=1y&interval=1d`, {
      cache: "no-store",
      /* Yahoo avvisar anrop utan webbläsarlik User-Agent. */
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Yahoo svarade ${res.status} för ${ticker}`);
    return parseYahooChart(ticker, await res.json());
  },
};
