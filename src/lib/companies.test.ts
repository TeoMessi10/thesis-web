import assert from "node:assert/strict";
import { test } from "node:test";
import {
  companyList,
  KNOWN_COMPANIES,
  matchExactTicker,
  resolveQuery,
  routeOnCompanyPage,
  routeQuestion,
  type QuestionContext,
} from "./companies.ts";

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

/* Hur användare faktiskt skriver namnen. Första namnet provas även i genitiv. */
const OMXS30_NAMES: Record<string, string[]> = {
  ABB: ["ABB"],
  "ADDT-B": ["Addtech"],
  ALFA: ["Alfa Laval", "ALFA"],
  "ASSA-B": ["Assa Abloy", "Assa"],
  AZN: ["AstraZeneca", "Astra Zeneca", "Astra"],
  "ATCO-A": ["Atlas Copco", "Atlas"],
  BOL: ["Boliden", "BOL"],
  "EPI-A": ["Epiroc"],
  EQT: ["EQT"],
  "ERIC-B": ["Ericsson", "LM Ericsson"],
  "ESSITY-B": ["Essity"],
  EVO: ["Evolution", "Evolution Gaming"],
  "HM-B": ["H&M", "HM", "H & M", "H och M", "Hennes & Mauritz", "Hennes och Mauritz"],
  "HEXA-B": ["Hexagon"],
  "INDU-C": ["Industrivärden"],
  "INVE-B": ["Investor", "Investor AB"],
  "NIBE-B": ["Nibe", "NIBE Industrier"],
  "NDA-SE": ["Nordea", "Nordea Bank"],
  "SAAB-B": ["Saab"],
  SAND: ["Sandvik", "SAND"],
  "SEB-A": ["SEB", "Skandinaviska Enskilda Banken"],
  "SKA-B": ["Skanska"],
  "SKFVER-B": ["SKF Vertevo", "Vertevo"],
  "SKF-B": ["SKF"],
  "SCA-B": ["SCA", "Svenska Cellulosa"],
  "SHB-A": ["Handelsbanken", "Svenska Handelsbanken", "SHB"],
  "SWED-A": ["Swedbank"],
  SOBI: ["Sobi", "Swedish Orphan Biovitrum"],
  "TEL2-B": ["Tele2", "Tele 2"],
  TELIA: ["Telia", "Telia Company"],
  "VOLV-B": ["Volvo"],
};

test("katalogen är de 31 värdepapperen i OMXS30", () => {
  assert.equal(KNOWN_COMPANIES.length, 31);
  assert.deepEqual(KNOWN_COMPANIES.map((c) => c.ticker).sort(), Object.keys(OMXS30_NAMES).sort());
});

for (const [ticker, names] of Object.entries(OMXS30_NAMES)) {
  test(`känner igen ${names[0]} (${ticker}) i löptext, genitiv och som ticker`, () => {
    const catalogName = KNOWN_COMPANIES.find((c) => c.ticker === ticker)!.name;
    const questions = [
      ...[...names, ticker, catalogName].map((name) => `Hur gick det för ${name} i Q3?`),
      `Vad är ${names[0]}s rörelsemarginal?`,
      `Vad är ${names[0]}:s rörelsemarginal?`,
      `vilka risker lyfter ${names[0].toLowerCase()}s ledning fram?`,
      `Vad är ${ticker}:s kassaflöde?`,
      `Vad driver ${names[0]}-aktien?`,
    ];
    for (const question of questions) {
      assert.deepEqual(resolveQuery(question), { status: "match", ticker, question });
    }
    for (const onlyName of [...names, catalogName, ticker, ticker.toLowerCase()]) {
      assert.deepEqual(resolveQuery(onlyName), { status: "match", ticker, question: "" }, onlyName);
    }
    assert.deepEqual(resolveQuery(`${names[0]}, vilka risker finns?`), {
      status: "match",
      ticker,
      question: "vilka risker finns?",
    });
  });
}

test("SKF och SKF Vertevo hålls isär men kan nämnas tillsammans", () => {
  assert.deepEqual(resolveQuery("Jämför SKF och SKF Vertevo"), {
    status: "multiple",
    tickers: ["SKFVER-B", "SKF-B"],
    question: "Jämför SKF och SKF Vertevo",
  });
});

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
  "Hur går det för Lifco?",
  "Hur mycket sand används i betong?",
  "Vad är alfa i en portfölj?",
  "What should an investor look for?",
  "Var hittar jag investor relations?",
  "Vad ska bolagen göra nu?",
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
  assert.equal(matchExactTicker("sand"), "SAND");
  assert.equal(matchExactTicker("LIFCO-B"), null);
});

test("engelska ordet investor blir inte ett andra bolag", () => {
  assert.equal(resolveQuery("What should investors know about Volvo?").status, "match");
});

test("bolagslistan utan API: alla 31, med rapport bara för de redan indexerade", () => {
  const list = companyList(null);
  assert.equal(list.length, 31);
  assert.deepEqual(
    list.filter((c) => c.has_reports).map((c) => c.ticker),
    [ERICSSON, EVOLUTION, VOLVO],
  );
});

test("bolagslistan: API:t har företräde och saknade OMXS30-bolag fylls på", () => {
  const sandvik = {
    id: "uuid",
    ticker: "SAND",
    name: "Sandvik AB",
    sector: "Industri",
    has_reports: true,
    latest_period: "Q3 2026",
    latest_released_at: "2026-10-19",
  };
  const list = companyList([sandvik]);
  assert.equal(list.length, 31);
  assert.deepEqual(list.filter((c) => c.has_reports), [sandvik]);
});

const EMPTY: QuestionContext = {
  locked: null,
  last: null,
  pending: null,
  available: [VOLVO, ERICSSON, EVOLUTION],
};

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

test("första frågan utan bolag erbjuder bolagen med rapport", () => {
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

test("på en bolagssida blir allt om ett annat bolag en konflikt", () => {
  const conflict = (tickers: string[], question: string) => ({
    action: "clarify",
    reason: "filter-conflict",
    tickers,
    question,
  });
  const route = (raw: string, pending: string | null = null) => routeOnCompanyPage(raw, VOLVO, pending);

  assert.deepEqual(route("Hur gick Ericsson?"), conflict([VOLVO, ERICSSON], "Hur gick Ericsson?"));
  assert.deepEqual(route("Ericsson"), conflict([VOLVO, ERICSSON], ""));
  assert.deepEqual(route("Ericsson", "Hur gick Ericsson?"), conflict([VOLVO, ERICSSON], "Hur gick Ericsson?"));
  assert.deepEqual(route("Volvo", "Hur gick Ericsson?"), {
    action: "ask",
    ticker: VOLVO,
    question: "Hur gick Ericsson?",
    followUp: false,
  });
  assert.equal(route("Hur gick det?").action, "ask");
});
