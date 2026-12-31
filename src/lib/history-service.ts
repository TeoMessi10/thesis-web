import { needsRefresh } from "./market-hours.ts";
import type { HistoryProvider, Period, PriceHistory } from "./price-history.ts";

/* Väntetid innan ett misslyckat försök görs om. */
const RETRY_MS = 60_000;

interface Entry {
  history: PriceHistory | null;
  fetchedAt: Date | null;
  triedAt: number;
  inflight: Promise<void> | null;
}

/**
 * Kurshistorik med minnescache per bolag och period. Uppdateras enligt samma
 * regler som kurserna: högst var 15:e minut under börstid, inte alls när börsen
 * är stängd. Misslyckas en hämtning visas den senast hämtade historiken.
 */
export function createHistoryService({
  provider,
  clock = () => new Date(),
}: {
  provider: HistoryProvider;
  clock?: () => Date;
}) {
  const cache = new Map<string, Entry>();

  async function refresh(entry: Entry, ticker: string, period: Period, now: Date) {
    entry.triedAt = now.getTime();
    try {
      const history = await provider.fetchHistory(ticker, period);
      if (history) Object.assign(entry, { history, fetchedAt: now });
    } catch (e) {
      console.warn(`Kurshistorik saknas från ${provider.source}: ${ticker} ${period}`, e instanceof Error ? e.message : e);
    }
  }

  return async function getHistory(ticker: string, period: Period): Promise<PriceHistory | null> {
    const key = `${ticker}:${period}`;
    const now = clock();
    const entry: Entry = cache.get(key) ?? {
      history: null,
      fetchedAt: null,
      triedAt: Number.NEGATIVE_INFINITY,
      inflight: null,
    };
    cache.set(key, entry);

    if (!entry.inflight && needsRefresh(entry.fetchedAt, now) && now.getTime() - entry.triedAt >= RETRY_MS) {
      entry.inflight = refresh(entry, ticker, period, now).finally(() => {
        entry.inflight = null;
      });
    }
    await entry.inflight;
    return entry.history;
  };
}
