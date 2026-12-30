import assert from "node:assert/strict";
import { test } from "node:test";
import { citedPages, parseAnswer, parseInline } from "./answer.ts";

test("sidcitat blir egna noder", () => {
  assert.deepEqual(parseInline("Marginalen var 14,2% [s. 3]."), [
    { type: "text", text: "Marginalen var 14,2% " },
    { type: "cite", pages: [3], raw: "[s. 3]" },
    { type: "text", text: "." },
  ]);
});

test("listor och intervall av sidor tolkas", () => {
  for (const [raw, pages] of [
    ["[s. 3, 5]", [3, 5]],
    ["[s. 3, s. 5]", [3, 5]],
    ["[s. 12–14]", [12, 13, 14]],
    ["[s. 3 och 5]", [3, 5]],
    ["[S.7]", [7]],
  ] as const) {
    assert.deepEqual(parseInline(raw), [{ type: "cite", pages: [...pages], raw }]);
  }
});

test("andra hakparenteser lämnas som text", () => {
  for (const raw of ["[1]", "[s. 5, tabell 3]", "[MSEK]"]) {
    assert.deepEqual(parseInline(raw), [{ type: "text", text: raw }]);
  }
});

test("rubriker, listor och stycken delas upp", () => {
  const blocks = parseAnswer("## Risker\n\nInledning:\n- **Tullar** [s. 4]\n\n- Valuta\n  fortsättning\n\nSlut.");
  assert.deepEqual(
    blocks.map((b) => b.type),
    ["heading", "paragraph", "list", "paragraph"],
  );
  const list = blocks[2];
  assert.ok(list.type === "list");
  assert.equal(list.items.length, 2);
});

test("numrering fortsätter efter en underlista", () => {
  const blocks = parseAnswer("1. Ett\n   - a\n2. Två");
  assert.deepEqual(
    blocks.map((b) => b.type === "list" && [b.ordered, b.start]),
    [
      [true, 1],
      [false, 1],
      [true, 2],
    ],
  );
});

test("tabeller får rubrikrad och rader", () => {
  const [table] = parseAnswer("| Mått | Q3 |\n|---|---|\n| Marginal | 14,2% [s. 3] |");
  assert.ok(table.type === "table");
  assert.equal(table.head.length, 2);
  assert.equal(table.rows.length, 1);
});

test("citedPages hittar citat i fetstil, listor och tabeller", () => {
  const blocks = parseAnswer("**Upp 4% [s. 2]**\n\n- x [s. 5]\n\n| a |\n|---|\n| b [s. 9] |");
  assert.deepEqual([...citedPages(blocks)], [2, 5, 9]);
});
