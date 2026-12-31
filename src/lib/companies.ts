import type { CompanyListItem } from "./types.ts";

/* OMXS30-katalogen: namn och sektor speglar scripts/omxs30.py i thesis-api.
   Den används för att känna igen bolag i fritext och som reserv när
   GET /api/v1/companies inte svarar. Vilka bolag som har en indexerad rapport
   avgörs av API:t, se companyList(). */

export interface KnownCompany {
  ticker: string;
  name: string;
  sector: string;
  /* Namn/alias som regex-fragment i gemener, matchas oavsett skiftläge. Hela
     tickern ("epi-a") läggs till automatiskt. Aktieslag behövs inte: "volv"
     träffar även "VOLV-B" eftersom bindestrecket är en ordgräns. */
  aliases: string[];
  /* Tickern är också ett vanligt ord ("sand") och räknas bara i versaler. */
  ambiguousTicker?: true;
}

export const KNOWN_COMPANIES: KnownCompany[] = [
  { ticker: "VOLV-B", name: "Volvo AB", sector: "Industri", aliases: ["volvo", "volv"] },
  { ticker: "ERIC-B", name: "Ericsson", sector: "Telekom", aliases: ["(?:lm )?ericsson", "eric"] },
  { ticker: "EVO", name: "Evolution AB", sector: "Spelutveckling", aliases: ["evolution"] },
  { ticker: "ABB", name: "ABB", sector: "Industri", aliases: [] },
  { ticker: "ADDT-B", name: "Addtech AB", sector: "Industri", aliases: ["addtech", "addt"] },
  { ticker: "ALFA", name: "Alfa Laval AB", sector: "Industri", aliases: ["alfa[ -]?laval"], ambiguousTicker: true },
  { ticker: "ASSA-B", name: "ASSA ABLOY AB", sector: "Industri", aliases: ["assa[ -]?abloy", "assa", "abloy"] },
  { ticker: "AZN", name: "AstraZeneca", sector: "Hälsovård", aliases: ["astra[ -]?zeneca", "astra"] },
  { ticker: "ATCO-A", name: "Atlas Copco AB", sector: "Industri", aliases: ["atlas[ -]?copco", "atlas", "atco"] },
  { ticker: "BOL", name: "Boliden AB", sector: "Råvaror", aliases: ["boliden"], ambiguousTicker: true },
  { ticker: "EPI-A", name: "Epiroc AB", sector: "Industri", aliases: ["epiroc"] },
  { ticker: "EQT", name: "EQT AB", sector: "Finans", aliases: [] },
  { ticker: "ESSITY-B", name: "Essity AB", sector: "Dagligvaror", aliases: ["essity"] },
  {
    ticker: "HM-B",
    name: "H&M",
    sector: "Sällanköpsvaror",
    aliases: ["h ?& ?m", "h (?:och|and) m", "hm", "hennes(?: ?& ?| och | and )mauritz"],
  },
  { ticker: "HEXA-B", name: "Hexagon AB", sector: "Teknik", aliases: ["hexagon", "hexa"] },
  { ticker: "INDU-C", name: "Industrivärden AB", sector: "Finans", aliases: ["industriv[äa]rden", "indu"] },
  { ticker: "INVE-B", name: "Investor AB", sector: "Finans", aliases: ["investor", "inve"] },
  { ticker: "NIBE-B", name: "NIBE Industrier AB", sector: "Industri", aliases: ["nibe"] },
  { ticker: "NDA-SE", name: "Nordea", sector: "Finans", aliases: ["nordea"] },
  { ticker: "SAAB-B", name: "Saab AB", sector: "Industri", aliases: ["saab"] },
  { ticker: "SAND", name: "Sandvik AB", sector: "Industri", aliases: ["sandvik"], ambiguousTicker: true },
  { ticker: "SEB-A", name: "SEB", sector: "Finans", aliases: ["seb", "(?:skandinaviska )?enskilda banken"] },
  { ticker: "SKA-B", name: "Skanska AB", sector: "Industri", aliases: ["skanska"] },
  { ticker: "SKFVER-B", name: "SKF Vertevo AB", sector: "Industri", aliases: ["skf[ -]vertevo", "vertevo", "skfver"] },
  { ticker: "SKF-B", name: "SKF", sector: "Industri", aliases: ["skf(?![ -]vertevo)"] },
  { ticker: "SCA-B", name: "SCA", sector: "Råvaror", aliases: ["sca", "svenska cellulosa(?: aktiebolaget)?"] },
  { ticker: "SHB-A", name: "Handelsbanken", sector: "Finans", aliases: ["(?:svenska )?handelsbank(?:en)?", "shb"] },
  { ticker: "SWED-A", name: "Swedbank AB", sector: "Finans", aliases: ["swedbank"] },
  { ticker: "SOBI", name: "Sobi", sector: "Hälsovård", aliases: ["swedish orphan biovitrum", "biovitrum"] },
  { ticker: "TEL2-B", name: "Tele2 AB", sector: "Telekom", aliases: ["tele ?2", "tel2"] },
  { ticker: "TELIA", name: "Telia Company AB", sector: "Telekom", aliases: [] },
];

/* Bolag som var indexerade innan GET /api/v1/companies fanns. */
const FALLBACK_WITH_REPORTS = new Set(["VOLV-B", "ERIC-B", "EVO"]);

/** Bolagslistan i namnordning. API:t har företräde; OMXS30-bolag som saknas där
    (eller alla, när `fromApi` är null) fylls på från den lokala katalogen. */
export function companyList(fromApi: CompanyListItem[] | null): CompanyListItem[] {
  const listed = new Set(fromApi?.map((c) => c.ticker));
  const missing = KNOWN_COMPANIES.filter((c) => !listed.has(c.ticker)).map(({ ticker, name, sector }) => ({
    id: ticker,
    ticker,
    name,
    sector,
    has_reports: fromApi === null && FALLBACK_WITH_REPORTS.has(ticker),
    latest_period: null,
    latest_released_at: null,
  }));
  return [...(fromApi ?? []), ...missing].sort((a, b) => a.name.localeCompare(b.name, "sv"));
}

/* Ordgränser för hand: \b räknar å, ä och ö som skiljetecken. */
const WORD_START = "(?<![\\p{L}\\p{N}])";
const WORD_END = "(?![\\p{L}\\p{N}])";

/* Sammansättningar som pekar på bolaget ("volvokoncernen", "ericssonaktien").
   En öppen prefixmatchning skulle även ta ord som "evolutionsteori". */
const COMPOUNDS = "koncern|grupp|aktie|bolag|ledning|rapport";

function wordPattern(names: string[], flags: string): RegExp {
  return new RegExp(
    `${WORD_START}(?:${names.join("|")})(?:s?-?(?:${COMPOUNDS})\\p{L}*|s)?${WORD_END}`,
    flags,
  );
}

function companyPatterns({ ticker, aliases, ambiguousTicker }: KnownCompany): RegExp[] {
  return ambiguousTicker
    ? [wordPattern(aliases, "giu"), wordPattern([ticker], "gu")]
    : [wordPattern([...aliases, ticker], "giu")];
}

const PATTERNS = KNOWN_COMPANIES.map((c) => ({ ticker: c.ticker, patterns: companyPatterns(c) }));

/* Uttryck som innehåller ett bolagsnamn men betyder något annat. */
const NOT_A_COMPANY = [
  /* Volvo Cars (VOLCAR-B) är ett annat börsbolag än Volvo AB och ingår inte i OMXS30. */
  new RegExp(`${WORD_START}volvo[\\s-]+(?:cars?|personvagnar)${WORD_END}`, "giu"),
  new RegExp(`${WORD_START}investor[\\s-]+relations?${WORD_END}`, "giu"),
  /* Engelska ordet "investor": gemener efter ett engelskt ord. Annars är det bolaget. */
  new RegExp(
    `${WORD_START}(?:[Aa]n?|[Tt]he|[Aa]s|[Ff]or|[Tt]o|[Ss]hould|[Dd]o|[Cc]an|[Ww]ill|[Rr]etail|[Pp]rivate)\\s+investors?${WORD_END}`,
    "gu",
  ),
];

/* Ord som hör till ett bolagsnamn utan att vara en fråga ("Volvo B", "Evolution Gaming"). */
const NAME_FILLER = new RegExp(
  `${WORD_START}(?:ab|abp|plc|ltd|publ|a|b|c|group|gaming|bank|company|industrier)${WORD_END}`,
  "giu",
);

export function findCompany(ticker: string): KnownCompany | undefined {
  return KNOWN_COMPANIES.find((c) => c.ticker === ticker);
}

/** Är hela inmatningen exakt en känd ticker (t.ex. "evo" eller "VOLV-B")? */
export function matchExactTicker(text: string): string | null {
  return findCompany(text.trim().toUpperCase())?.ticker ?? null;
}

/** Alla kända bolag som nämns i texten, utan dubbletter. */
function findTickersInText(text: string): string[] {
  const searchable = NOT_A_COMPANY.reduce((t, phrase) => t.replace(phrase, " "), text);
  return PATTERNS.filter(({ patterns }) => patterns.some((p) => searchable.search(p) !== -1)).map((p) => p.ticker);
}

/** Innehåller texten bara bolagsnamn/ticker och ingen egentlig fråga? */
function isOnlyCompanyName(text: string): boolean {
  const rest = PATTERNS.flatMap((p) => p.patterns).reduce((t, pattern) => t.replace(pattern, " "), text);
  return !/[\p{L}\p{N}]/u.test(rest.replace(NAME_FILLER, " "));
}

/* `question` är tom när användaren bara skrivit ett bolagsnamn. */
export type ResolvedQuery =
  | { status: "match"; ticker: string; question: string }
  | { status: "multiple"; tickers: string[]; question: string }
  | { status: "none"; question: string };

/** Tolkar fritext och försöker hitta vilket bolag frågan gäller.

   - "EVO"                              → match EVO, question: ""
   - "EVO, vilka risker finns?"         → match EVO, question: "vilka risker finns?"
   - "Hur gick Volvos marginal?"        → match VOLV-B, question: hela frågan
   - "Jämför Volvo och Ericsson"        → multiple [VOLV-B, ERIC-B]
   - "Vad händer på börsen?"            → none */
export function resolveQuery(raw: string): ResolvedQuery {
  const text = raw.trim();
  const exact = matchExactTicker(text);
  if (exact) return { status: "match", ticker: exact, question: "" };

  const tickers = findTickersInText(text);

  if (tickers.length === 0) return { status: "none", question: text };
  if (tickers.length > 1) return { status: "multiple", tickers, question: text };

  const [ticker] = tickers;
  if (isOnlyCompanyName(text)) return { status: "match", ticker, question: "" };

  /* Ledande "TICKER, …" eller "Atlas Copco: …" → resten är frågan. Blanksteget
     krävs så att genitivformen "VOLV-B:s marginal" inte delas. */
  const prefixed = text.match(/^([^,:]+)[,:]\s+(.+)$/s);
  if (prefixed && findTickersInText(prefixed[1]).length > 0 && isOnlyCompanyName(prefixed[1])) {
    return { status: "match", ticker, question: prefixed[2].trim() };
  }
  return { status: "match", ticker, question: text };
}

export interface QuestionContext {
  /** Bolaget som är valt i filtret, om något. */
  locked: string | null;
  /** Senast matchade bolag — gäller för följdfrågor utan bolagsnamn. */
  last: string | null;
  /** Fråga som väntar på att användaren anger bolag. */
  pending: string | null;
  /** Bolag som erbjuds när frågan inte nämner något: de med indexerad rapport. */
  available: string[];
}

export type ClarifyReason = "no-company" | "multiple" | "filter-conflict" | "no-question";

export type QuestionRoute =
  | { action: "ask"; ticker: string; question: string; followUp: boolean }
  | { action: "clarify"; reason: ClarifyReason; tickers: string[]; question: string };

/** Avgör om frågan kan ställas direkt, och till vilket bolag, eller om
    användaren först måste förtydliga. Gissar aldrig mellan flera bolag. */
export function routeQuestion(raw: string, { locked, last, pending, available }: QuestionContext): QuestionRoute {
  const resolved = resolveQuery(raw);
  const { question } = resolved;
  const mentioned =
    resolved.status === "match" ? [resolved.ticker] : resolved.status === "multiple" ? resolved.tickers : [];

  if (resolved.status === "match" && !question) {
    return pending
      ? { action: "ask", ticker: resolved.ticker, question: pending, followUp: false }
      : { action: "clarify", reason: "no-question", tickers: mentioned, question: "" };
  }

  if (locked) {
    return mentioned.length > 0 && !mentioned.includes(locked)
      ? { action: "clarify", reason: "filter-conflict", tickers: [locked, ...mentioned], question }
      : { action: "ask", ticker: locked, question, followUp: false };
  }

  if (resolved.status === "match") {
    return { action: "ask", ticker: resolved.ticker, question, followUp: false };
  }
  if (resolved.status === "multiple") {
    return { action: "clarify", reason: "multiple", tickers: mentioned, question };
  }
  if (last) return { action: "ask", ticker: last, question, followUp: true };
  return {
    action: "clarify",
    reason: "no-company",
    tickers: available,
    question,
  };
}

/** Som routeQuestion, men för en bolagssida där bolaget inte går att byta.
    Allt som gäller ett annat bolag blir en konflikt, även när bara bolagets namn
    skrivs (då är `question` tom). Sidans bolag ligger alltid först i `tickers`. */
export function routeOnCompanyPage(raw: string, ticker: string, pending: string | null): QuestionRoute {
  const route = routeQuestion(raw, { locked: ticker, last: null, pending, available: [] });
  const target = route.action === "ask" ? route.ticker : route.tickers[0];
  if (target === ticker) return route;
  return { action: "clarify", reason: "filter-conflict", tickers: [ticker, target], question: route.question };
}
