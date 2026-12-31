import { stockholmTime } from "./market-hours.ts";
import {
  closeOnOrBefore,
  monthsBefore,
  pctChange,
  type DailyClose,
  type ProviderQuote,
  type QuoteProvider,
} from "./stock-quote.ts";
import type { HistoryProvider, Period, PriceHistory } from "./price-history.ts";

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
            dataGranularity?: string;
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

/* Tätare punkter ju kortare period, så att grafen får 20–260 punkter. */
const HISTORY_RANGES: Record<Period, { range: string; interval: string }> = {
  "1D": { range: "1d", interval: "5m" },
  "1V": { range: "5d", interval: "30m" },
  "1M": { range: "1mo", interval: "1d" },
  "6M": { range: "6mo", interval: "1d" },
  "1Å": { range: "1y", interval: "1d" },
  "5Å": { range: "5y", interval: "1wk" },
};

/** Plockar ut kursserien ur ett svar från Yahoos chart-endpoint. */
export function parseYahooHistory(body: unknown): PriceHistory | null {
  const result = (body as YahooChart | null)?.chart?.result?.[0];
  const closes = result?.indicators?.quote?.[0]?.close ?? [];
  const points = (result?.timestamp ?? []).flatMap((time, i) => {
    const close = closes[i];
    return usable(close) ? [{ time, close }] : [];
  });

  /* Serien under dagen slutar före stängningsauktionen. Med senaste avslut som
     sista punkt slutar grafen på samma kurs som visas i sidhuvudet. */
  const { regularMarketPrice: price, regularMarketTime: time, dataGranularity } = result?.meta ?? {};
  const intraday = dataGranularity?.endsWith("m");
  if (intraday && usable(price) && time && points.length > 0 && time > points[points.length - 1].time) {
    points.push({ time, close: price });
  }

  if (points.length < 2) return null;
  const iso = (epochSeconds: number) => new Date(epochSeconds * 1000).toISOString();
  return {
    closes: points.map((p) => p.close),
    from: iso(points[0].time),
    to: iso(points[points.length - 1].time),
  };
}

async function fetchChart(ticker: string, range: string, interval: string): Promise<unknown> {
  const res = await fetch(`${BASE}/${encodeURIComponent(ticker)}.ST?range=${range}&interval=${interval}`, {
    cache: "no-store",
    /* Yahoo avvisar anrop utan webbläsarlik User-Agent. */
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Yahoo svarade ${res.status} för ${ticker}`);
  return res.json();
}

/** Gratis och utan nyckel, ca 15 minuters fördröjning. */
export const yahooProvider: QuoteProvider & HistoryProvider = {
  source: "yahoo",
  async fetchQuote(ticker) {
    return parseYahooChart(ticker, await fetchChart(ticker, "1y", "1d"));
  },
  async fetchHistory(ticker, period) {
    const { range, interval } = HISTORY_RANGES[period];
    return parseYahooHistory(await fetchChart(ticker, range, interval));
  },
};
