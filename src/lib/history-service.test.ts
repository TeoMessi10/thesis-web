import assert from "node:assert/strict";
import { test } from "node:test";
import { createHistoryService } from "./history-service.ts";
import type { PriceHistory } from "./price-history.ts";

const history = (close: number): PriceHistory => ({
  closes: [100, close],
  from: "2026-12-01T08:00:00.000Z",
  to: "2026-12-30T08:00:00.000Z",
});

/** Tjänsten med styrbar klocka och en leverantör som räknar anropen. */
function setup(start: string) {
  const state = { now: new Date(start), calls: [] as string[], reply: async (): Promise<PriceHistory | null> => history(1) };
  const getHistory = createHistoryService({
    clock: () => state.now,
    provider: {
      source: "test",
      fetchHistory(ticker, period) {
        state.calls.push(`${ticker} ${period}`);
        return state.reply();
      },
    },
  });
  return { state, getHistory };
}

test("cachar per bolag och period, och delar pågående hämtning", async () => {
  const { state, getHistory } = setup("2026-12-29T10:00:00+01:00");
  await Promise.all([getHistory("VOLV-B", "6M"), getHistory("VOLV-B", "6M")]);
  await getHistory("VOLV-B", "6M");
  await getHistory("VOLV-B", "1D");
  await getHistory("EVO", "6M");
  assert.deepEqual(state.calls, ["VOLV-B 6M", "VOLV-B 1D", "EVO 6M"]);
});

test("hämtar om efter 15 minuter under börstid men inte när börsen är stängd", async () => {
  const { state, getHistory } = setup("2026-12-29T10:00:00+01:00");
  await getHistory("EVO", "1D");
  state.now = new Date("2026-12-29T10:14:00+01:00");
  await getHistory("EVO", "1D");
  assert.equal(state.calls.length, 1);
  state.now = new Date("2026-12-29T10:15:00+01:00");
  await getHistory("EVO", "1D");
  assert.equal(state.calls.length, 2);

  state.now = new Date("2026-12-30T18:00:00+01:00");
  await getHistory("EVO", "1D");
  state.now = new Date("2027-01-02T12:00:00+01:00");
  await getHistory("EVO", "1D");
  assert.equal(state.calls.length, 3);
});

test("behåller senaste historiken vid fel och väntar en minut före nytt försök", async (t) => {
  t.mock.method(console, "warn", () => {});
  const { state, getHistory } = setup("2026-12-29T10:00:00+01:00");
  await getHistory("EVO", "1D");

  state.reply = async () => {
    throw new Error("Yahoo svarade 500");
  };
  state.now = new Date("2026-12-29T10:20:00+01:00");
  assert.deepEqual(await getHistory("EVO", "1D"), history(1));
  await getHistory("EVO", "1D");
  assert.equal(state.calls.length, 2);

  state.reply = async () => history(2);
  state.now = new Date("2026-12-29T10:21:00+01:00");
  assert.deepEqual(await getHistory("EVO", "1D"), history(2));
});
