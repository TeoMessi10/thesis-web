import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createQuoteService, type QuoteStore } from "./quote-service.ts";
import type { ProviderQuote, StockQuote } from "./stock-quote.ts";

const TICKERS = ["VOLV-B", "SAND", "SKFVER-B"];
const at = (local: string) => new Date(`${local}:00+01:00`);

const quote = (ticker: string): ProviderQuote => ({
  ticker,
  price: 100,
  change_1d: 1,
  pct_1d: 1,
  pct_1m: 2,
  pct_1y: 3,
  prev_close: 99,
  close_1m: 98,
  close_1y: 97,
  currency: "SEK",
  market_time: null,
});

function setup({ start, failing = [], store }: { start: string; failing?: string[]; store?: QuoteStore }) {
  const state = { now: at(start), calls: [] as string[], failing: new Set(failing) };
  const getSnapshot = createQuoteService({
    tickers: TICKERS,
    provider: {
      source: "test",
      async fetchQuote(ticker) {
        state.calls.push(ticker);
        if (state.failing.has(ticker)) throw new Error("nere");
        return quote(ticker);
      },
    },
    store,
    clock: () => state.now,
  });
  /** Antal externa anrop som en förfrågan vid tidpunkten orsakar. */
  const callsAt = async (local: string) => {
    state.now = at(local);
    const before = state.calls.length;
    await getSnapshot();
    return state.calls.length - before;
  };
  return { state, getSnapshot, callsAt };
}

const quiet = (t: TestContext) => t.mock.method(console, "warn", () => {});

test("under börstid: högst en hämtning per 15 minuter", async () => {
  const { callsAt } = setup({ start: "2026-12-30T10:00" });
  assert.equal(await callsAt("2026-12-30T10:00"), 3);
  assert.equal(await callsAt("2026-12-30T10:14"), 0);
  assert.equal(await callsAt("2026-12-30T10:15"), 3);
});

test("stängningslåsning en gång, sedan noll anrop till nästa handelsdag", async () => {
  const { callsAt } = setup({ start: "2026-12-30T17:20" });
  assert.equal(await callsAt("2026-12-30T17:20"), 3);
  assert.equal(await callsAt("2026-12-30T17:40"), 0);
  assert.equal(await callsAt("2026-12-30T17:55"), 3);
  for (const quietTime of ["2026-12-30T22:00", "2026-12-31T11:00", "2027-01-01T11:00", "2027-01-03T11:00"]) {
    assert.equal(await callsAt(quietTime), 0, quietTime);
  }
  assert.equal(await callsAt("2027-01-04T09:01"), 3);
});

test("samtidiga förfrågningar delar på en hämtning", async () => {
  const { state, getSnapshot } = setup({ start: "2026-12-30T10:00" });
  const snapshots = await Promise.all(Array.from({ length: 20 }, () => getSnapshot()));
  assert.equal(state.calls.length, 3);
  assert.ok(snapshots.every((s) => Object.keys(s.quotes).length === 3));
});

test("ett bolag som misslyckas påverkar inte de andra och försöks igen efter 15 minuter", async (t) => {
  quiet(t);
  const { state, getSnapshot, callsAt } = setup({ start: "2026-12-30T20:00", failing: ["SAND"] });
  assert.deepEqual(Object.keys((await getSnapshot()).quotes), ["VOLV-B", "SKFVER-B"]);
  assert.equal(await callsAt("2026-12-30T20:10"), 0);
  state.failing.clear();
  assert.equal(await callsAt("2026-12-30T20:15"), 1);
  assert.equal(await callsAt("2026-12-30T20:30"), 0);
});

test("gamla kurser behålls när källan är nere", async (t) => {
  quiet(t);
  const { state, getSnapshot } = setup({ start: "2026-12-30T10:00" });
  const first = await getSnapshot();
  TICKERS.forEach((ticker) => state.failing.add(ticker));
  state.now = at("2026-12-30T10:20");
  const second = await getSnapshot();
  assert.deepEqual(second.quotes, first.quotes);
  assert.equal(second.updatedAt, at("2026-12-30T10:00").toISOString());
});

test("delad cache: en ny instans läser sparade kurser utan externa anrop", async () => {
  const saved = new Map<string, StockQuote>();
  const store: QuoteStore = {
    load: async () => [...saved.values()],
    save: async (quotes) => quotes.forEach((q) => saved.set(q.ticker, q)),
  };
  const first = setup({ start: "2026-12-30T18:00", store });
  assert.equal(await first.callsAt("2026-12-30T18:00"), 3);
  assert.equal(saved.size, 3);

  const second = setup({ start: "2027-01-02T12:00", store });
  assert.equal(await second.callsAt("2027-01-02T12:00"), 0);
  assert.equal(Object.keys((await second.getSnapshot()).quotes).length, 3);
});

test("tom delad cache (tabellen saknas) faller tillbaka på minnescachen", async () => {
  const store: QuoteStore = { load: async () => [], save: async () => {} };
  const { callsAt } = setup({ start: "2026-12-30T18:00", store });
  assert.equal(await callsAt("2026-12-30T18:00"), 3);
  assert.equal(await callsAt("2026-12-30T18:30"), 0);
});
