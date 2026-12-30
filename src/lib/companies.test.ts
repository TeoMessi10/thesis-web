import assert from "node:assert/strict";
import { test } from "node:test";
import { matchExactTicker, resolveQuery, routeQuestion, type QuestionContext } from "./companies.ts";

const VOLVO = "VOLV-B";
const ERICSSON = "ERIC-B";
const EVOLUTION = "EVO";

const MATCHES: [string, string][] = [
  // Tickers
  ["Hur gick det för VOLV-B?", VOLVO],
  ["volv-b marginal", VOLVO],
  ["Vad är VOLV-B:s rörelsemarginal?", VOLVO],
  ["volv b omsättning", VOLVO],
  ["Risker i eric-b", ERICSSON],
  ["Vad driver evo just nu?", EVOLUTION],
  // Bolagsnamn
  ["Vilka risker finns i att köpa Volvo?", VOLVO],
  ["Hur mår ericsson?", ERICSSON],
  ["Vad säger Evolution Gaming om Asien?", EVOLUTION],
  // Svensk genitiv och sammansättningar
  ["Vilka är de största riskerna i Volvos senaste rapport?", VOLVO],
  ["Hur utvecklades Ericssons rörelsemarginal?", ERICSSON],
  ["Vad driver Evolutions tillväxt?", EVOLUTION],
  ["Hur går det för Volvokoncernen?", VOLVO],
  ["Volvokoncernens kassaflöde", VOLVO],
  ["Volvo-koncernen i Europa", VOLVO],
  ["Vad påverkar Ericssonaktien?", ERICSSON],
  // Engelsk genitiv, rakt och typografiskt apostroftecken
  ["What is Volvo's operating margin?", VOLVO],
  ["What is Ericsson’s outlook?", ERICSSON],
  ["evolution's risks", EVOLUTION],
];

for (const [input, ticker] of MATCHES) {
  test(`matchar ${ticker}: ${input}`, () => {
    assert.deepEqual(resolveQuery(input), { status: "match", ticker, question: input });
  });
}

for (const input of [
  "Vad händer på börsen?",
  "Hur ser marginalen ut?",
  "Vad säger evolutionsteorin?",
  "Finns det en revolution på gång?",
  "Hur går det för Sandvik?",
  "Hur många bilar sålde Volvo Cars?",
  "",
]) {
  test(`hittar inget bolag: "${input}"`, () => {
    assert.deepEqual(resolveQuery(input), { status: "none", question: input });
  });
}

test("flera bolag ger ett förtydligande i stället för det första", () => {
  for (const [input, tickers] of [
    ["Jämför Volvos och Ericssons marginal", [VOLVO, ERICSSON]],
    ["Ericsson eller Volvo?", [VOLVO, ERICSSON]],
    ["Volvo, är ni bättre än Evolution?", [VOLVO, EVOLUTION]],
    ["VOLV-B/ERIC-B/EVO", [VOLVO, ERICSSON, EVOLUTION]],
    ["Volvo-Ericsson", [VOLVO, ERICSSON]],
  ] as const) {
    assert.deepEqual(resolveQuery(input), { status: "multiple", tickers: [...tickers], question: input });
  }
});

test("samma bolag nämnt flera gånger är en enda träff", () => {
  assert.equal(resolveQuery("Är Volvo (VOLV-B) och Volvokoncernen samma sak?").status, "match");
});

test("bara ett bolagsnamn ger tom fråga", () => {
  for (const input of ["EVO", " volvo ", "Volvo?", "Volvo AB", "volv-b", "Volvo B"]) {
    const result = resolveQuery(input);
    assert.equal(result.status, "match", input);
    assert.equal(result.question, "", input);
  }
});

test("ledande bolag med komma eller kolon skalas av frågan", () => {
  assert.deepEqual(resolveQuery("EVO, vilka risker finns?"), {
    status: "match",
    ticker: EVOLUTION,
    question: "vilka risker finns?",
  });
  assert.deepEqual(resolveQuery("Volvo: hur gick Q3?"), {
    status: "match",
    ticker: VOLVO,
    question: "hur gick Q3?",
  });
});

test("matchExactTicker är okänslig för skiftläge", () => {
  assert.equal(matchExactTicker("volv-b"), VOLVO);
  assert.equal(matchExactTicker("SAND"), null);
});

const EMPTY: QuestionContext = { locked: null, last: null, pending: null };

test("följdfråga utan bolagsnamn går till senaste bolaget", () => {
  assert.deepEqual(routeQuestion("Och kassaflödet?", { ...EMPTY, last: ERICSSON }), {
    action: "ask",
    ticker: ERICSSON,
    question: "Och kassaflödet?",
    followUp: true,
  });
});

test("ett nytt bolagsnamn går före det senaste bolaget", () => {
  const route = routeQuestion("Hur gick Volvos kassaflöde?", { ...EMPTY, last: ERICSSON });
  assert.ok(route.action === "ask");
  assert.equal(route.ticker, VOLVO);
  assert.equal(route.followUp, false);
});

test("första frågan utan bolag erbjuder alla bolag", () => {
  const route = routeQuestion("Vilka risker finns?", EMPTY);
  assert.ok(route.action === "clarify");
  assert.equal(route.reason, "no-company");
  assert.deepEqual(route.tickers, [VOLVO, ERICSSON, EVOLUTION]);
});

test("flera bolag kräver förtydligande även i en följdfråga", () => {
  const route = routeQuestion("Jämför Volvo och Evolution", { ...EMPTY, last: ERICSSON });
  assert.ok(route.action === "clarify");
  assert.equal(route.reason, "multiple");
  assert.deepEqual(route.tickers, [VOLVO, EVOLUTION]);
});

test("filtret avgör när frågan nämner det låsta bolaget eller inget bolag", () => {
  for (const input of ["Vilka risker finns?", "Jämför Volvo med Ericsson"]) {
    const route = routeQuestion(input, { ...EMPTY, locked: VOLVO });
    assert.ok(route.action === "ask", input);
    assert.equal(route.ticker, VOLVO);
  }
});

test("filtret krockar med ett annat bolag i frågan", () => {
  const route = routeQuestion("Hur gick Ericssons marginal?", { ...EMPTY, locked: VOLVO });
  assert.ok(route.action === "clarify");
  assert.equal(route.reason, "filter-conflict");
  assert.deepEqual(route.tickers, [VOLVO, ERICSSON]);
});

test("ett ensamt bolagsnamn besvarar det väntande förtydligandet", () => {
  assert.deepEqual(routeQuestion("Volvo", { ...EMPTY, pending: "Vilka risker finns?" }), {
    action: "ask",
    ticker: VOLVO,
    question: "Vilka risker finns?",
    followUp: false,
  });
  const route = routeQuestion("Volvo", EMPTY);
  assert.ok(route.action === "clarify");
  assert.equal(route.reason, "no-question");
});
