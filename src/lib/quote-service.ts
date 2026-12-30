import { createLimiter } from "./limit.ts";
import { isMarketOpen, needsRefresh, REFRESH_INTERVAL_MS } from "./market-hours.ts";
import type { QuoteProvider, StockQuote, StockQuoteSnapshot } from "./stock-quote.ts";

/** Cache som delas mellan serverinstanser. */
export interface QuoteStore {
  load(): Promise<StockQuote[]>;
  save(quotes: StockQuote[]): Promise<void>;
}

const MAX_PARALLEL = 8;
/* Väntetid efter ett försök som inte gav några kurser alls. */
const EMPTY_RETRY_MS = 60_000;

/**
 * Kurser med minnescache, valfri delad cache och marknadsstyrd uppdatering.
 * Samtidiga förfrågningar i samma serverinstans delar på en enda uppdatering.
 */
export function createQuoteService({
  tickers,
  provider,
  store = null,
  clock = () => new Date(),
}: {
  tickers: string[];
  provider: QuoteProvider;
  store?: QuoteStore | null;
  clock?: () => Date;
}) {
  const cache = new Map<string, StockQuote>();
  let lastAttempt = Number.NEGATIVE_INFINITY;
  let inflight: Promise<void> | null = null;

  const staleTickers = (now: Date) =>
    tickers.filter((t) => {
      const cached = cache.get(t);
      return needsRefresh(cached ? new Date(cached.fetched_at) : null, now);
    });

  function remember(quotes: StockQuote[]) {
    for (const quote of quotes) {
      const cached = cache.get(quote.ticker);
      if (!cached || Date.parse(quote.fetched_at) > Date.parse(cached.fetched_at)) cache.set(quote.ticker, quote);
    }
  }

  async function fetchQuotes(wanted: string[], now: Date): Promise<StockQuote[]> {
    const limit = createLimiter(MAX_PARALLEL);
    const results = await Promise.allSettled(wanted.map((t) => limit(() => provider.fetchQuote(t))));
    const failed = wanted.filter((_, i) => {
      const result = results[i];
      return result.status === "rejected" || result.value === null;
    });
    if (failed.length > 0) console.warn(`Kurser saknas från ${provider.source}: ${failed.join(", ")}`);

    return results.flatMap((r) =>
      r.status === "fulfilled" && r.value
        ? [{ ...r.value, fetched_at: now.toISOString(), source: provider.source }]
        : [],
    );
  }

  async function refresh(now: Date) {
    if (store) remember(await store.load());
    const stale = staleTickers(now);
    if (stale.length === 0) return;

    lastAttempt = now.getTime();
    const fetched = await fetchQuotes(stale, now);
    remember(fetched);
    if (store && fetched.length > 0) await store.save(fetched);
  }

  return async function getSnapshot(): Promise<StockQuoteSnapshot> {
    const now = clock();
    const retryAfter = cache.size > 0 ? REFRESH_INTERVAL_MS : EMPTY_RETRY_MS;
    if (inflight) await inflight;
    else if (staleTickers(now).length > 0 && now.getTime() - lastAttempt >= retryAfter) {
      inflight = refresh(now).finally(() => {
        inflight = null;
      });
      await inflight;
    }

    const updatedAt = [...cache.values()].map((q) => q.fetched_at).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1);
    return { quotes: Object.fromEntries(cache), marketOpen: isMarketOpen(now), updatedAt: updatedAt ?? null };
  };
}
