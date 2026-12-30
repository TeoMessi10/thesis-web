import "../../../test/page-loader.mjs";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { prerender } from "react-dom/static";
import type { StockQuote, StockQuoteSnapshot } from "../../../lib/stock-quote.ts";
import type { CompanyListItem } from "../../../lib/types.ts";

const { default: CompaniesPage } = await import("./page.tsx");

const company = (ticker: string, name: string, latest_period: string | null = null): CompanyListItem => ({
  id: ticker,
  ticker,
  name,
  sector: "Industri",
  has_reports: latest_period !== null,
  latest_period,
  latest_released_at: null,
});

const quote = (ticker: string, pct_1d: number | null, pct_1m: number | null, pct_1y: number | null): StockQuote => ({
  ticker,
  price: 100,
  change_1d: null,
  pct_1d,
  pct_1m,
  pct_1y,
  prev_close: null,
  close_1m: null,
  close_1y: null,
  currency: "SEK",
  market_time: null,
  fetched_at: "2026-12-30T16:50:00.000Z",
  source: "test",
});

/** Renderar sidan med påhittade svar från API:t och kurstjänsten. */
async function renderPage(t: TestContext, { companies, quotes }: { companies: CompanyListItem[]; quotes: StockQuote[] }) {
  const requests: string[] = [];
  t.mock.method(globalThis, "fetch", async (input: string | URL | Request) => {
    requests.push(input instanceof Request ? input.url : String(input));
    return Response.json(companies);
  });
  const snapshot: StockQuoteSnapshot = {
    quotes: Object.fromEntries(quotes.map((q) => [q.ticker, q])),
    marketOpen: false,
    updatedAt: null,
  };
  /* getOmxs30Snapshot() återanvänder tjänsten som redan finns i processen. */
  Object.assign(globalThis, { omxs30Service: async () => snapshot });

  const { prelude } = await prerender(createElement(CompaniesPage), { progressiveChunkSize: Infinity });
  return { html: await new Response(prelude).text(), requests };
}

const text = (html: string) => html.replace(/<[^>]*>/g, "").trim();
const cells = (row: string) => [...row.matchAll(/<t([hd])\b[^>]*>(.*?)<\/t\1>/gs)].map((m) => m[2]);

function rowFor(html: string, ticker: string): string {
  const row = html.match(/<tr\b.*?<\/tr>/gs)?.find((r) => r.includes(`href="/${ticker}"`));
  assert.ok(row, `raden för ${ticker} saknas`);
  return row;
}

/** Procentcellerna: etiketten (syns bara i mobilvyn) och värdet. */
const changes = (row: string) =>
  cells(row)
    .slice(1, -1)
    .map((cell) => [...cell.matchAll(/<span[^>]*>(.*?)<\/span>/gs)].map((m) => text(m[1])));

const VOLVO = company("VOLV-B", "Volvo AB", "Q3 2026");

test("tabellen har kolumnerna Idag, 1 månad och 1 år", async (t) => {
  const { html } = await renderPage(t, { companies: [VOLVO], quotes: [] });
  const head = html.match(/<thead.*?<\/thead>/s)?.[0] ?? "";
  assert.deepEqual(cells(head).map(text), ["Bolag", "Idag", "1 månad", "1 år", "Fråga AI:n"]);
});

test("varje period visar procent med tecken, färg och etikett för mobilvyn", async (t) => {
  const { html } = await renderPage(t, { companies: [VOLVO], quotes: [quote("VOLV-B", 1.234, -0.8, 0.001)] });
  const row = rowFor(html, "VOLV-B");
  assert.deepEqual(changes(row), [
    ["Idag", "+1,23%"],
    ["1 månad", "−0,80%"],
    ["1 år", "0,00%"],
  ]);
  assert.match(row, /text-sage[^>]*>\+1,23%/);
  assert.match(row, /text-verm[^>]*>−0,80%/);
});

test("saknad kursdata visas som streck, för en period eller hela bolaget", async (t) => {
  const { html } = await renderPage(t, {
    companies: [VOLVO, company("VOLCAR-B", "Volvo Cars")],
    quotes: [quote("VOLV-B", 1, 2, null)],
  });
  const values = (ticker: string) => changes(rowFor(html, ticker)).map(([, value]) => value);
  assert.deepEqual(values("VOLV-B"), ["+1,00%", "+2,00%", "—"]);
  assert.deepEqual(values("VOLCAR-B"), ["—", "—", "—"]);
});

test("raden behåller bolagslänk, ticker, rapportperiod och AI-knapp", async (t) => {
  const { html } = await renderPage(t, { companies: [VOLVO, company("SAND", "Sandvik AB")], quotes: [] });
  const volvo = rowFor(html, "VOLV-B");
  assert.match(volvo, /<a[^>]*href="\/VOLV-B"[^>]*>Volvo AB<\/a>/);
  assert.match(text(cells(volvo)[0]), /VOLV-B · Q3 2026$/);
  assert.match(volvo, /href="\/dashboard\?bolag=VOLV-B"/);

  const sandvik = rowFor(html, "SAND");
  assert.match(text(cells(sandvik)[0]), /SAND$/);
  assert.match(sandvik, /Rapport kommer snart/);
});

test("sidan hämtar bara bolagslistan, inga nyckeltal ur rapporter", async (t) => {
  const { html, requests } = await renderPage(t, { companies: [VOLVO], quotes: [quote("VOLV-B", 1, 2, 3)] });
  assert.equal(requests.length, 1);
  assert.match(requests[0], /\/api\/v1\/companies$/);
  assert.doesNotMatch(html, /nyckeltal|Övrigt i rapporten/i);
  assert.match(html, /kursutveckling på aktiemarknaden/);
});
