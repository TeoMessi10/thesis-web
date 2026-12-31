import "../../test/page-loader.mjs";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { prerender } from "react-dom/static";
import type { PriceHistory } from "../../lib/price-history.ts";
import type { StockQuote } from "../../lib/stock-quote.ts";

const { default: CompanyPage, generateMetadata } = await import("./page.tsx");

const COMPANIES = [
  { id: "1", ticker: "VOLV-B", name: "Volvo AB", sector: "Industri", has_reports: true, latest_period: "Q3 2026", latest_released_at: null },
  { id: "2", ticker: "SAND", name: "Sandvik AB", sector: "Industri", has_reports: false, latest_period: null, latest_released_at: null },
];

const QUOTE: StockQuote = {
  ticker: "VOLV-B",
  price: 354.2,
  change_1d: 0.6,
  pct_1d: 0.17,
  pct_1m: 6.4,
  pct_1y: -2.5,
  prev_close: 353.6,
  close_1m: null,
  close_1y: null,
  currency: "SEK",
  market_time: "2026-12-30T16:29:55.000Z",
  fetched_at: "2026-12-30T16:50:00.000Z",
  source: "yahoo",
};
const HISTORY: PriceHistory = {
  closes: [300, 340, 354.2],
  from: "2026-06-30T07:00:00.000Z",
  to: "2026-12-30T08:00:00.000Z",
};

/** Ersätter backend, kurser och historik. Returnerar adresserna som hämtas. */
function mockData(t: TestContext, { quotes = [QUOTE], backendUp = true }: { quotes?: StockQuote[]; backendUp?: boolean } = {}) {
  const requests: string[] = [];
  t.mock.method(console, "warn", () => {});
  t.mock.method(globalThis, "fetch", async (input: string) => {
    requests.push(input);
    if (!backendUp) throw new TypeError("fetch failed");
    if (input.endsWith("/companies")) return Response.json(COMPANIES);
    if (input.endsWith("/metrics")) return Response.json({ quarter: null, metrics: [] });
    return Response.json({ detail: "Bolaget finns inte" }, { status: 404 });
  });
  Object.assign(globalThis, {
    omxs30Service: async () => ({
      quotes: Object.fromEntries(quotes.map((q) => [q.ticker, q])),
      marketOpen: false,
      updatedAt: null,
    }),
    historyService: async () => HISTORY,
  });
  return requests;
}

const props = (ticker: string, q?: string) => ({
  params: Promise.resolve({ ticker }),
  searchParams: Promise.resolve({ q }),
});

async function renderPage(ticker: string) {
  const { prelude } = await prerender(await CompanyPage(props(ticker)), { progressiveChunkSize: Infinity });
  const html = await new Response(prelude).text();
  return { html, text: html.replace(/<!--.*?-->/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ") };
}

/** Next signalerar 404 och omdirigering med fel som har en `digest`. */
const digest = (ticker: string, q?: string) =>
  CompanyPage(props(ticker, q)).then(
    () => null,
    (e: { digest?: string }) => e.digest ?? null,
  );

test("/VOLV-B visar kurs, utveckling och graf", async (t) => {
  mockData(t);
  const { html, text } = await renderPage("VOLV-B");
  assert.match(text, /354,20 SEK/);
  assert.match(text, /Idag \+0,17% 1 månad \+6,40% 1 år −2,50%/);
  assert.match(text, /Senaste avslut 30 december 2026 kl\. 17:29 · fördröjd ca 15 min/);
  assert.match(html, /<svg[^>]*aria-label="Volvo AB, prisutveckling 6 mån"/);
  assert.match(html, /aria-label="Ställ en fråga om Volvo AB"/);
});

test("saknad kurs visas som saknad, inte som noll", async (t) => {
  mockData(t, { quotes: [] });
  const { text } = await renderPage("VOLV-B");
  assert.match(text, /Kursen är inte tillgänglig just nu/);
  assert.doesNotMatch(text, /0,00/);
});

test("bolag utan rapport visar kurs och graf men ingen frågeruta", async (t) => {
  const requests = mockData(t, { quotes: [{ ...QUOTE, ticker: "SAND", price: 250 }] });
  const { html, text } = await renderPage("SAND");
  assert.match(text, /250,00 SEK/);
  assert.match(html, /aria-label="Sandvik AB, prisutveckling 6 mån"/);
  assert.match(text, /Rapport kommer snart för Sandvik AB/);
  assert.doesNotMatch(html, /<textarea/);
  assert.ok(!requests.some((url) => url.endsWith("/metrics")));
});

test("/volv-b hittar bolaget och skickar vidare till /VOLV-B med frågan kvar", async (t) => {
  mockData(t);
  assert.equal(await digest("volv-b"), "NEXT_REDIRECT;replace;/VOLV-B;308;");
  assert.equal(await digest("Volv-b", "Hur gick det?"), "NEXT_REDIRECT;replace;/VOLV-B?q=Hur+gick+det%3F;308;");
});

test("okänd ticker ger 404", async (t) => {
  const requests = mockData(t);
  assert.equal(await digest("FINNSINTE"), "NEXT_HTTP_ERROR_FALLBACK;404");
  assert.ok(requests.some((url) => url.endsWith("/companies/FINNSINTE")));

  requests.length = 0;
  assert.equal(await digest("wp-login.php"), "NEXT_HTTP_ERROR_FALLBACK;404");
  assert.deepEqual(requests, [], "adresser som inte kan vara en ticker når aldrig backend");
});

test("svarar inte backend fungerar OMXS30-bolagen ändå, och andra får inte 404", async (t) => {
  mockData(t, { backendUp: false });
  assert.match((await renderPage("VOLV-B")).text, /354,20 SEK/);
  assert.match((await renderPage("VITEC")).text, /Bolaget kunde inte hämtas just nu/);
});

test("titeln innehåller bolagets namn och ticker", async (t) => {
  mockData(t);
  assert.deepEqual(await generateMetadata(props("VOLV-B")), { title: "Volvo AB (VOLV-B) — Thesis" });
  assert.deepEqual(await generateMetadata(props("FINNSINTE")), { title: "Bolag saknas — Thesis" });
});
