import assert from "node:assert/strict";
import { test } from "node:test";
import { companyList } from "./companies.ts";
import { filterRows, sortRows, type MarketRow } from "./market-table.ts";
import type { StockQuote } from "./stock-quote.ts";

const PCT_1Y: Record<string, number | null> = { "VOLV-B": 20, SAND: -5, "SKFVER-B": null };
const rows: MarketRow[] = companyList(null)
  .filter((c) => c.ticker in PCT_1Y)
  .map((company) => ({ company, quote: { pct_1y: PCT_1Y[company.ticker] } as StockQuote }));
const tickers = (list: MarketRow[]) => list.map((r) => r.company.ticker);

test("saknade värden hamnar sist åt båda hållen", () => {
  assert.deepEqual(tickers(sortRows(rows, { key: "pct_1y", descending: true })), ["VOLV-B", "SAND", "SKFVER-B"]);
  assert.deepEqual(tickers(sortRows(rows, { key: "pct_1y", descending: false })), ["SAND", "VOLV-B", "SKFVER-B"]);
});

test("sorterar på namn", () => {
  assert.deepEqual(tickers(sortRows(rows, { key: "name", descending: true })), ["VOLV-B", "SKFVER-B", "SAND"]);
});

test("söker på namn, ticker, sektor och alias", () => {
  const all: MarketRow[] = companyList(null).map((company) => ({ company, quote: undefined }));
  assert.deepEqual(tickers(filterRows(all, "hm")), ["HM-B"]);
  assert.deepEqual(tickers(filterRows(all, "volv-b")), ["VOLV-B"]);
  assert.deepEqual(tickers(filterRows(all, "skf")).sort(), ["SKF-B", "SKFVER-B"]);
  assert.deepEqual(tickers(filterRows(all, "hälsovård")).sort(), ["AZN", "SOBI"]);
  assert.equal(filterRows(all, " ").length, 31);
  assert.equal(filterRows(all, "xyz").length, 0);
});
