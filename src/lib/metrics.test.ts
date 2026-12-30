import assert from "node:assert/strict";
import { test } from "node:test";
import { groupMetrics } from "./metrics.ts";

const metric = (label: string, value = "1") => ({ label, value, unit: null, page_number: 1 });
const group = (...input: string[]) => groupMetrics(input.map((l) => metric(l)));
const labels = (...input: string[]) => group(...input).columns.map((m) => m?.label ?? null);

test("nyckeltal hamnar i rätt kolumn oavsett ordning", () => {
  assert.deepEqual(
    labels("Operativt kassaflöde", "Resultat per aktie", "Rörelsemarginal", "Justerat rörelseresultat", "Intäkter"),
    ["Intäkter", "Justerat rörelseresultat", "Rörelsemarginal", "Resultat per aktie", "Operativt kassaflöde"],
  );
});

test("exakt etikett går före en närliggande", () => {
  assert.equal(labels("Justerat rörelseresultat", "Rörelseresultat")[1], "Rörelseresultat");
});

test("närliggande mått hamnar bland övriga, inte i fel kolumn", () => {
  const others = ["EBITDA", "EBITDA-marginal", "Organisk omsättningstillväxt", "Nettoresultat"];
  const { columns, rest } = group(...others);
  assert.deepEqual(columns, [null, null, null, null, null]);
  assert.deepEqual(
    rest.map((m) => m.label),
    others,
  );
});
