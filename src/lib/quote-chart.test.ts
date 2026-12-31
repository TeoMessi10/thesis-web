import assert from "node:assert/strict";
import { test } from "node:test";
import { buildChart } from "./quote-chart.ts";

test("prisnivåerna får decimaler när kurserna ligger tätt", () => {
  assert.deepEqual(buildChart([280, 380]).gridLabels, ["387", "347", "307"]);
  assert.deepEqual(buildChart([353.7, 355.5]).gridLabels, ["355,6", "354,9", "354,2"]);
  assert.deepEqual(buildChart([53.4, 53.7]).gridLabels, ["53,72", "53,60", "53,48"]);
});
