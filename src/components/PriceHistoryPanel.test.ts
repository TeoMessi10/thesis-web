import { render } from "../test/dom.ts";
import assert from "node:assert/strict";
import { beforeEach, test, type TestContext } from "node:test";
import { createElement } from "react";
import type { PriceHistory } from "../lib/price-history.ts";

const { default: PriceHistoryPanel } = await import("./PriceHistoryPanel.tsx");
const { GET } = await import("../app/api/price-history/route.ts");

const SIX_MONTHS: PriceHistory = {
  closes: [300, 340, 354],
  from: "2026-06-30T07:00:00.000Z",
  to: "2026-12-30T08:00:00.000Z",
};

const epoch = (iso: string) => Date.parse(iso) / 1000;
const yahooBody = (from: string, to: string, close: number[], interval: string) => ({
  chart: { result: [{ meta: { dataGranularity: interval }, timestamp: [epoch(from), epoch(to)], indicators: { quote: [{ close }] } }] },
});
const DAY = yahooBody("2026-12-30T08:00:00Z", "2026-12-30T16:25:00Z", [353, 355], "5m");
const FIVE_YEARS = yahooBody("2022-01-03T08:00:00Z", "2026-12-30T08:00:00Z", [100, 354], "1wk");

/** Panelen mot den riktiga routen och cachen. Bara backend och Yahoo är påhittade. */
async function panel(t: TestContext, yahoo: (range: string | null) => unknown, initial: PriceHistory | null = SIX_MONTHS) {
  const ranges: (string | null)[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith("/api/price-history")) return GET(new Request(`http://localhost${url}`));
    if (url.endsWith("/api/v1/companies")) return Response.json([]);
    const range = new URL(url).searchParams.get("range");
    ranges.push(range);
    const body = yahoo(range);
    return body ? Response.json(body) : new Response(null, { status: 500 });
  });
  const page = await render(createElement(PriceHistoryPanel, { ticker: "VOLV-B", name: "Volvo AB", initial }));
  const line = () => page.find("svg path[stroke]").getAttribute("d");
  return { ...page, ranges, line };
}

beforeEach(() => Object.assign(globalThis, { historyService: undefined }));

test("startar på 6 månader med historiken från servern", async (t) => {
  const { text, find, ranges } = await panel(t, () => null);
  assert.match(text(), /Pris · 6 mån/);
  assert.match(text(), /30 juni 2026 – 30 dec\. 2026/);
  assert.equal(find("button[aria-pressed=true]").textContent, "6M");
  assert.deepEqual(ranges, []);
});

test("periodknapparna byter data i grafen", async (t) => {
  const { click, text, find, line, ranges } = await panel(t, (range) => (range === "1d" ? DAY : FIVE_YEARS));
  const sixMonths = line();

  await click("button", "1D");
  assert.match(text(), /Pris · 1 dag/);
  assert.match(text(), /30 dec\. 2026, 09:00–17:25/);
  assert.equal(find("button[aria-pressed=true]").textContent, "1D");
  assert.equal(find("svg").getAttribute("aria-label"), "Volvo AB, prisutveckling 1 dag");
  assert.notEqual(line(), sixMonths);

  await click("button", "5Å");
  assert.match(text(), /3 jan\. 2022 – 30 dec\. 2026/);
  assert.deepEqual(ranges, ["1d", "5y"]);

  await click("button", "6M");
  assert.equal(line(), sixMonths);
  await click("button", "1D");
  assert.deepEqual(ranges, ["1d", "5y"], "redan hämtade perioder hämtas inte igen");
});

test("alla knappar har en period hos Yahoo", async (t) => {
  const { click, ranges } = await panel(t, () => FIVE_YEARS);
  for (const key of ["1D", "1V", "1M", "1Å", "5Å"]) await click("button", key);
  assert.deepEqual(ranges, ["1d", "5d", "1mo", "1y", "5y"]);
});

test("saknad historik ger ett meddelande, aldrig en påhittad graf", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { click, text, find } = await panel(t, () => null, null);
  assert.match(text(), /Kurshistorik saknas för perioden just nu/);
  await click("button", "1D");
  assert.match(text(), /Kurshistorik saknas för perioden just nu/);
  assert.throws(() => find("svg"));
});

test("routen avvisar okänd period och okänt bolag utan att anropa Yahoo", async (t) => {
  const { ranges } = await panel(t, () => DAY);
  t.mock.method(console, "warn", () => {});
  const status = async (query: string) => (await GET(new Request(`http://localhost/api/price-history?${query}`))).status;
  assert.equal(await status("ticker=VOLV-B&period=2M"), 400);
  assert.equal(await status("ticker=..%2F..%2Fx&period=1D"), 404);
  assert.deepEqual(ranges, []);
});
