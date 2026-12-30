import assert from "node:assert/strict";
import { test } from "node:test";
import { isMarketOpen, isTradingDay, needsRefresh } from "./market-hours.ts";

/* Vintertid är UTC+1 och sommartid UTC+2 — tiderna nedan är svensk tid. */
const winter = (local: string) => new Date(`${local}:00+01:00`);
const summer = (local: string) => new Date(`${local}:00+02:00`);

/* Vardagar utan handel enligt Yahoos dagsserie för VOLV-B. */
const CLOSED_WEEKDAYS = [
  "2024-01-01", "2024-03-29", "2024-04-01", "2024-05-01", "2024-05-09", "2024-06-06", "2024-06-21",
  "2024-12-24", "2024-12-25", "2024-12-26", "2024-12-31",
  "2025-01-01", "2025-01-06", "2025-04-18", "2025-04-21", "2025-05-01", "2025-05-29", "2025-06-06",
  "2025-06-20", "2025-12-24", "2025-12-25", "2025-12-26", "2025-12-31",
  "2026-01-01", "2026-01-06", "2026-04-03", "2026-04-06", "2026-05-01", "2026-05-14", "2026-06-19",
  "2026-12-24", "2026-12-25", "2026-12-31",
];

test("exakt rätt vardagar är börshelgdagar 2024–2026", () => {
  const closed: string[] = [];
  for (let t = Date.UTC(2024, 0, 1); t <= Date.UTC(2026, 11, 31); t += 86_400_000) {
    const day = new Date(t);
    const date = day.toISOString().slice(0, 10);
    if (day.getUTCDay() % 6 !== 0 && !isTradingDay(date)) closed.push(date);
  }
  assert.deepEqual(closed, CLOSED_WEEKDAYS);
});

test("börsen är öppen 09:00–17:30 svensk tid, sommar som vinter", () => {
  for (const at of [winter, summer]) {
    const day = at === winter ? "2026-12-30" : "2026-07-01";
    assert.equal(isMarketOpen(at(`${day}T08:59`)), false);
    assert.equal(isMarketOpen(at(`${day}T09:00`)), true);
    assert.equal(isMarketOpen(at(`${day}T17:30`)), true);
    assert.equal(isMarketOpen(at(`${day}T17:31`)), false);
  }
  assert.equal(isMarketOpen(winter("2026-12-27T11:00")), false, "söndag");
  assert.equal(isMarketOpen(summer("2026-06-19T11:00")), false, "midsommarafton");
});

test("under börstid hämtas kurser om efter 15 minuter", () => {
  const fetched = winter("2026-12-30T10:00");
  assert.equal(needsRefresh(fetched, winter("2026-12-30T10:14")), false);
  assert.equal(needsRefresh(fetched, winter("2026-12-30T10:15")), true);
});

test("efter stängning hämtas stängningskurserna exakt en gång", () => {
  const duringSession = winter("2026-12-30T17:29");
  assert.equal(needsRefresh(duringSession, winter("2026-12-30T17:45")), false, "auktionen är inte klar hos källan");
  assert.equal(needsRefresh(duringSession, winter("2026-12-30T17:50")), true);
  assert.equal(needsRefresh(winter("2026-12-30T17:50"), winter("2026-12-30T23:59")), false);
});

test("stängningskurserna gäller över kväll, helg och helgdagar", () => {
  const lockedOnWednesday = winter("2026-12-30T17:52");
  for (const now of ["2026-12-31T11:00", "2027-01-01T11:00", "2027-01-02T11:00", "2027-01-04T08:59"]) {
    assert.equal(needsRefresh(lockedOnWednesday, winter(now)), false, now);
  }
  assert.equal(needsRefresh(lockedOnWednesday, winter("2027-01-04T09:00")), true, "nästa handelsdag");
});

test("missad stängning hämtas ikapp även på helgen", () => {
  const fridayAfternoon = winter("2026-12-11T15:00");
  assert.equal(needsRefresh(fridayAfternoon, winter("2026-12-12T12:00")), true);
  assert.equal(needsRefresh(winter("2026-12-12T12:00"), winter("2026-12-13T12:00")), false);
});

test("tom cache hämtas alltid", () => {
  assert.equal(needsRefresh(null, winter("2026-12-27T03:00")), true);
});
