/**
 * Börsdata — körs ENBART på servern (server components + route handlers).
 * Marknad, Bolag och bolagssidorna använder Yahoo Finance: `getOmxs30Snapshot()`
 * och `getCompanyHistory()` längst ned. Allt annat i filen är EODHD, som bara
 * landningssidan och OMXS30-indexet i naven använder. Det beskrivs här.
 *
 * Nyckeln (EODHD_API_KEY i .env.local) saknar NEXT_PUBLIC_-prefix och får
 * aldrig nå webbläsaren. Importera ALDRIG den här modulen som *värde* i en
 * "use client"-komponent — använd `import type` eller hämta data via /api/quotes.
 *
 * BUDGET: gratisplanen tillåter ~20 anrop/dygn. Därför:
 *  - Alla realtidskurser hämtas i ETT batchat anrop (hela TRACKED-listan) och
 *    delas via en in-memory-cache mellan SSR och alla pollande klienter.
 *  - Cachen förnyas marknadsmedvetet: ofta under börstid, sällan när stängt.
 *  - En hård dagskvot (EODHD_DAILY_BUDGET) räknar BÅDE kurs- och historikanrop.
 *  - Klienten pollar /api/quotes (billigt, träffar cachen) — inte EODHD direkt.
 *
 * Misslyckade anrop ger tom map/null så att UI:t döljer prisblock istället för
 * att visa felaktiga siffror.
 */

import type { Quote, QuoteSnapshot } from "./quote";
import type { StockQuoteSnapshot } from "./stock-quote";
import { KNOWN_COMPANIES } from "./companies";
import { spendBudget } from "./eodhd-budget";
import { isMarketOpen } from "./market-hours";
import { createHistoryService } from "./history-service";
import type { Period, PriceHistory } from "./price-history";
import { createQuoteService } from "./quote-service";
import { createSupabaseQuoteStore } from "./quote-store";
import { yahooProvider } from "./yahoo";

export type { Quote, QuoteSnapshot } from "./quote";
export type { ChartData } from "./quote-chart";
export { buildChart } from "./quote-chart";
export { fmtPrice, fmtSigned, fmtPct } from "./format";

const BASE = "https://eodhd.com/api";

/* Symbolerna på landningssidan och i naven — hämtas i ETT anrop så att de delar
   samma cachade svar. */
const TRACKED = [
  "OMXS30",
  "VOLV-B",
  "ERIC-B",
  "INVE-B",
  "ATCO-A",
  "SEB-A",
  "HM-B",
  "EVO",
  "SAND",
  "ABB",
];

/* ---- Konfiguration (env med säkra defaultvärden som håller sig under 20/dygn) ---- */
const envInt = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
/* Hur ofta kurscachen får förnyas mot EODHD. Under börstid: ~90 min ⇒ ≤ ~6
   anrop på en 8,5 h handelsdag. När stängt: 6 h (kursen rör sig ändå inte). */
const REFRESH_OPEN_MS = envInt(process.env.EODHD_REFRESH_OPEN_MS, 90 * 60_000);
const REFRESH_CLOSED_MS = envInt(process.env.EODHD_REFRESH_CLOSED_MS, 6 * 60 * 60_000);
/* Historik (EOD) ändras en gång per dygn — cacha länge. */
const HISTORY_TTL_MS = envInt(process.env.EODHD_HISTORY_TTL_MS, 12 * 60 * 60_000);
/* Strypning av nya försök efter ett misslyckat anrop (skyddar budgeten). */
const MIN_RETRY_MS = envInt(process.env.EODHD_MIN_RETRY_MS, 60_000);

/* ---- Symbolmappning ---- */
/** Vår ticker → EODHD-symbol. Bolagen i databasen är Stockholmsnoterade. */
function toSymbol(ticker: string): string {
  if (ticker === "OMXS30") return "OMXS30.INDX";
  return `${ticker}.ST`;
}
function fromSymbol(code: string): string {
  return code.replace(/\.(ST|INDX)$/, "");
}

/* ---- Realtidskurser: en delad, budgetstyrd cache ---- */
interface EodRealtime {
  code?: string;
  close?: number | string;
  change?: number | string;
  change_p?: number | string;
}

let quoteCache: { quotes: Map<string, Quote>; asOf: number } | null = null;
let lastAttempt = 0;
let inflight: Promise<void> | null = null;

async function fetchTrackedFromEodhd(): Promise<Map<string, Quote> | null> {
  const key = process.env.EODHD_API_KEY;
  if (!key) return null;

  const [first, ...rest] = TRACKED.map(toSymbol);
  const params = new URLSearchParams({ api_token: key, fmt: "json" });
  if (rest.length > 0) params.set("s", rest.join(","));
  const url = `${BASE}/real-time/${encodeURIComponent(first)}?${params}`;

  try {
    /* Vi cachar själva (in-memory) — låt Next inte dubbelcacha. */
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    const data: EodRealtime | EodRealtime[] = await res.json();
    const list = Array.isArray(data) ? data : [data];
    const map = new Map<string, Quote>();
    for (const q of list) {
      const price = Number(q.close);
      // EODHD svarar "NA" för okända symboler — hoppa över dem.
      if (!q.code || !Number.isFinite(price)) continue;
      const change = Number(q.change);
      const pct = Number(q.change_p);
      const ticker = fromSymbol(q.code);
      map.set(ticker, {
        ticker,
        price,
        change: Number.isFinite(change) ? change : 0,
        changePct: Number.isFinite(pct) ? pct : 0,
      });
    }
    return map.size > 0 ? map : null;
  } catch {
    return null;
  }
}

/** Hämtar en hel kurs-snapshot (alla TRACKED), delad mellan SSR och /api/quotes.
   EODHD anropas bara när cachen är inaktuell, budgeten räcker och inget anrop
   nyligen misslyckats — oavsett hur många klienter som pollar samtidigt. */
export async function getQuoteSnapshot(): Promise<QuoteSnapshot> {
  const open = isMarketOpen();
  const interval = open ? REFRESH_OPEN_MS : REFRESH_CLOSED_MS;
  const now = Date.now();

  const fresh = quoteCache !== null && now - quoteCache.asOf < interval;
  const recentlyTried = now - lastAttempt < MIN_RETRY_MS;

  if (!fresh && !recentlyTried) {
    if (!inflight) {
      inflight = (async () => {
        if (!spendBudget()) return; // kvot slut ⇒ behåll befintlig cache
        lastAttempt = Date.now();
        const map = await fetchTrackedFromEodhd();
        if (map) quoteCache = { quotes: map, asOf: Date.now() };
      })().finally(() => {
        inflight = null;
      });
    }
    await inflight;
  }

  const quotes: Record<string, Quote> = {};
  if (quoteCache) for (const [k, v] of quoteCache.quotes) quotes[k] = v;
  return { quotes, marketOpen: open, asOf: quoteCache?.asOf ?? 0, refreshMs: interval };
}

/** Realtidskurser för en delmängd tickers (SSR-kompatibel — returnerar Map). */
export async function getQuotes(tickers: string[]): Promise<Map<string, Quote>> {
  const snap = await getQuoteSnapshot();
  const out = new Map<string, Quote>();
  for (const t of tickers) {
    const q = snap.quotes[t];
    if (q) out.set(t, q);
  }
  return out;
}

/* ---- Historik (EOD): in-memory-cache + samma dagsbudget ---- */
const historyCache = new Map<string, { closes: number[]; asOf: number }>();

/** Dagliga stängningskurser för de senaste `months` månaderna. */
export async function getPriceHistory(ticker: string, months = 6): Promise<number[] | null> {
  const key = process.env.EODHD_API_KEY;
  if (!key) return null;

  const cacheKey = `${ticker}:${months}`;
  const cached = historyCache.get(cacheKey);
  if (cached && Date.now() - cached.asOf < HISTORY_TTL_MS) return cached.closes;

  if (!spendBudget()) return cached?.closes ?? null; // kvot slut ⇒ ev. gammal data

  const from = new Date();
  from.setMonth(from.getMonth() - months);
  const url = `${BASE}/eod/${encodeURIComponent(toSymbol(ticker))}?period=d&from=${from
    .toISOString()
    .slice(0, 10)}&api_token=${key}&fmt=json`;

  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return cached?.closes ?? null;
    const data: { close?: number }[] = await res.json();
    const closes = data.map((d) => Number(d.close)).filter(Number.isFinite);
    if (closes.length < 2) return cached?.closes ?? null;
    historyCache.set(cacheKey, { closes, asOf: Date.now() });
    return closes;
  } catch {
    return cached?.closes ?? null;
  }
}

/* ---- Marknad, Bolag och bolagssidor: alla OMXS30-bolag med 1D/1M/1Y ---- */
type Omxs30Service = () => Promise<StockQuoteSnapshot>;
type HistoryService = (ticker: string, period: Period) => Promise<PriceHistory | null>;

/* Next kan ladda modulen en gång per sida och route. Utan en gemensam plats i
   processen skulle varje kopia få sin egen cache och göra egna anrop. */
const shared = globalThis as typeof globalThis & {
  omxs30Service?: Omxs30Service;
  historyService?: HistoryService;
};

/** Byt `provider` för att använda en annan kurskälla än Yahoo Finance. */
export function getOmxs30Snapshot(): Promise<StockQuoteSnapshot> {
  shared.omxs30Service ??= createQuoteService({
    tickers: KNOWN_COMPANIES.map((c) => c.ticker),
    provider: yahooProvider,
    store: createSupabaseQuoteStore(),
  });
  return shared.omxs30Service();
}

/** Kurshistorik till grafen på bolagssidan. Null när historik saknas. */
export function getCompanyHistory(ticker: string, period: Period): Promise<PriceHistory | null> {
  shared.historyService ??= createHistoryService({ provider: yahooProvider });
  return shared.historyService(ticker, period);
}
