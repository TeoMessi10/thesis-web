import assert from "node:assert/strict";
import { test } from "node:test";
import { monthsBefore } from "./stock-quote.ts";
import { parseYahooChart, parseYahooHistory } from "./yahoo.ts";

const epoch = (date: string, time = "09:00") => Date.parse(`${date}T${time}:00+01:00`) / 1000;

function chart({
  bars,
  price,
  previousClose,
  listed = "2000-01-03",
}: {
  bars: [date: string, close: number | null][];
  price: number;
  previousClose?: number;
  listed?: string;
}) {
  const today = bars[bars.length - 1][0];
  return {
    chart: {
      result: [
        {
          meta: {
            currency: "SEK",
            regularMarketPrice: price,
            regularMarketTime: epoch(today, "17:29"),
            firstTradeDate: epoch(listed),
            chartPreviousClose: previousClose,
          },
          timestamp: bars.map(([date]) => epoch(date)),
          indicators: { quote: [{ close: bars.map(([, close]) => close) }] },
        },
      ],
      error: null,
    },
  };
}

function near(actual: number | null | undefined, expected: number) {
  assert.ok(typeof actual === "number" && Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);
}

test("räknar 1D, 1M och 1Y mot rätt stängningskurser", () => {
  const quote = parseYahooChart(
    "VOLV-B",
    chart({
      bars: [
        ["2025-12-30", 250],
        ["2026-11-27", 400],
        ["2026-11-30", 320],
        ["2026-12-01", 500],
        ["2026-12-29", 100],
        ["2026-12-30", 200],
      ],
      price: 200,
    }),
  );
  assert.ok(quote);
  assert.deepEqual([quote.prev_close, quote.close_1m, quote.close_1y], [100, 320, 250]);
  assert.equal(quote.change_1d, 100);
  near(quote.pct_1d, 100);
  near(quote.pct_1m, -37.5);
  near(quote.pct_1y, -20);
  assert.equal(quote.market_time, "2026-12-30T16:29:00.000Z");
});

test("referensdag på en helg använder senaste stängning före helgen", () => {
  const quote = parseYahooChart(
    "SAND",
    chart({
      bars: [
        ["2025-12-15", 90], // måndag; ett år före 2026-12-14 är en söndag
        ["2026-11-13", 80], // fredag; en månad före är en lördag
        ["2026-11-16", 70],
        ["2026-12-11", 100],
        ["2026-12-14", 110],
      ],
      price: 110,
      previousClose: 88,
    }),
  );
  assert.equal(quote?.close_1m, 80);
  assert.equal(quote?.close_1y, 88);
});

test("SKFVER-B: en enda dagskurs ger 1D men varken 1M eller 1Y", () => {
  const quote = parseYahooChart(
    "SKFVER-B",
    chart({ bars: [["2026-12-30", 74.1]], price: 74.1, previousClose: 75.9, listed: "2026-12-01" }),
  );
  assert.ok(quote);
  near(quote.pct_1d, (74.1 / 75.9 - 1) * 100);
  assert.deepEqual([quote.pct_1m, quote.pct_1y, quote.close_1m, quote.close_1y], [null, null, null, null]);
});

test("nynoterad aktie får 1M men inte 1Y när historiken räcker en månad", () => {
  const quote = parseYahooChart(
    "NY",
    chart({
      bars: [["2026-10-01", 50], ["2026-12-29", 55], ["2026-12-30", 60]],
      price: 60,
      previousClose: 45,
      listed: "2026-10-01",
    }),
  );
  near(quote?.pct_1m, 20);
  assert.equal(quote?.pct_1y, null);
});

test("saknad kurs för gårdagen ger null i stället för en tvådagarsförändring", () => {
  const quote = parseYahooChart(
    "ABB",
    chart({ bars: [["2026-12-28", 50], ["2026-12-29", null], ["2026-12-30", 60]], price: 60 }),
  );
  assert.equal(quote?.price, 60);
  assert.equal(quote?.change_1d, null);
  assert.equal(quote?.pct_1d, null);
});

test("oanvändbara svar ger null", () => {
  for (const body of [null, {}, { chart: { result: null } }, { chart: { result: [{ meta: {} }] } }]) {
    assert.equal(parseYahooChart("ABB", body), null);
  }
});

test("en månad bakåt stannar på månadens sista dag", () => {
  assert.equal(monthsBefore("2026-03-31", 1), "2026-02-28");
  assert.equal(monthsBefore("2028-02-29", 12), "2027-02-28");
  assert.equal(monthsBefore("2026-01-15", 1), "2025-12-15");
});

function historyBody(interval: string, bars: [time: string, close: number | null][], lastTrade: string, price: number) {
  const seconds = (iso: string) => Date.parse(iso) / 1000;
  return {
    chart: {
      result: [
        {
          meta: { regularMarketPrice: price, regularMarketTime: seconds(lastTrade), dataGranularity: interval },
          timestamp: bars.map(([time]) => seconds(time)),
          indicators: { quote: [{ close: bars.map(([, close]) => close) }] },
        },
      ],
    },
  };
}

test("historik under dagen hoppar över luckor och slutar på senaste avslut", () => {
  const bars: [string, number | null][] = [
    ["2026-12-29T08:00:00Z", 350],
    ["2026-12-29T08:05:00Z", null],
    ["2026-12-29T16:25:00Z", 352],
  ];
  assert.deepEqual(parseYahooHistory(historyBody("5m", bars, "2026-12-29T16:29:55Z", 354.2)), {
    closes: [350, 352, 354.2],
    from: "2026-12-29T08:00:00.000Z",
    to: "2026-12-29T16:29:55.000Z",
  });
});

test("dagshistorik räknar inte senaste avslut två gånger", () => {
  const bars: [string, number][] = [
    ["2026-12-28T08:00:00Z", 350],
    ["2026-12-29T08:00:00Z", 354.2],
  ];
  assert.deepEqual(parseYahooHistory(historyBody("1d", bars, "2026-12-29T16:29:55Z", 354.2))?.closes, [350, 354.2]);
});

test("historik med färre än två kurser eller oväntat format ger null", () => {
  assert.equal(parseYahooHistory(historyBody("1d", [["2026-12-29T08:00:00Z", 74]], "2026-12-29T16:29:55Z", 74)), null);
  assert.equal(parseYahooHistory({ chart: { result: null } }), null);
  assert.equal(parseYahooHistory(null), null);
});
