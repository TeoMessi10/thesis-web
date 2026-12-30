/* Lokalt bolagsregister för frågetolkning på frontend.
   TODO(koppla): ersätt med en riktig lookup-/sök-endpoint i thesis-api
   (t.ex. GET /api/v1/companies eller /search) när den finns. Tills dess
   matchar vi mot de bolag som faktiskt är indexerade. */

export interface KnownCompany {
  ticker: string;
  name: string;
  /* Namn/alias i gemener som vi letar efter i fritext. Aktieslag ("-B") behövs
     inte: "volv" träffar även "VOLV-B" eftersom bindestrecket är en ordgräns. */
  aliases: string[];
}

export const KNOWN_COMPANIES: KnownCompany[] = [
  { ticker: "VOLV-B", name: "Volvo AB", aliases: ["volvo", "volv"] },
  { ticker: "ERIC-B", name: "Ericsson", aliases: ["ericsson", "eric"] },
  { ticker: "EVO", name: "Evolution", aliases: ["evolution", "evo"] },
];

/* Ordgränser för hand: \b räknar å, ä och ö som skiljetecken. */
const WORD_START = "(?<![\\p{L}\\p{N}])";
const WORD_END = "(?![\\p{L}\\p{N}])";

/* Sammansättningar som pekar på bolaget ("volvokoncernen", "ericssonaktien").
   En öppen prefixmatchning skulle även ta ord som "evolutionsteori". */
const COMPOUNDS = "koncern|grupp|aktie|bolag|ledning|rapport";

function companyPattern(company: KnownCompany): RegExp {
  const names = company.aliases.join("|");
  return new RegExp(
    `${WORD_START}(?:${names})(?:s?-?(?:${COMPOUNDS})\\p{L}*|s)?${WORD_END}`,
    "giu",
  );
}

const PATTERNS = KNOWN_COMPANIES.map((c) => ({ ticker: c.ticker, pattern: companyPattern(c) }));

/* Volvo Cars (VOLCAR-B) är ett annat börsbolag än Volvo AB och är inte indexerat. */
const VOLVO_CARS = new RegExp(`${WORD_START}volvo[\\s-]+(?:cars?|personvagnar)${WORD_END}`, "giu");

/* Ord som hör till ett bolagsnamn utan att vara en fråga ("Volvo B", "Evolution Gaming"). */
const NAME_FILLER = new RegExp(`${WORD_START}(?:ab|b|group|gaming|publ)${WORD_END}`, "giu");

export function findCompany(ticker: string): KnownCompany | undefined {
  return KNOWN_COMPANIES.find((c) => c.ticker === ticker);
}

/** Är hela inmatningen exakt en känd ticker (t.ex. "evo" eller "VOLV-B")? */
export function matchExactTicker(text: string): string | null {
  return findCompany(text.trim().toUpperCase())?.ticker ?? null;
}

/** Alla kända bolag som nämns i texten, utan dubbletter. */
function findTickersInText(text: string): string[] {
  const searchable = text.replace(VOLVO_CARS, " ");
  return PATTERNS.filter(({ pattern }) => searchable.search(pattern) !== -1).map((p) => p.ticker);
}

/** Innehåller texten bara bolagsnamn/ticker och ingen egentlig fråga? */
function isOnlyCompanyName(text: string): boolean {
  const rest = PATTERNS.reduce((t, { pattern }) => t.replace(pattern, " "), text);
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
  const tickers = findTickersInText(text);

  if (tickers.length === 0) return { status: "none", question: text };
  if (tickers.length > 1) return { status: "multiple", tickers, question: text };

  const [ticker] = tickers;
  if (isOnlyCompanyName(text)) return { status: "match", ticker, question: "" };

  /* Ledande "TICKER, …" eller "Volvo: …" → resten är frågan. Blanksteget krävs
     så att genitivformen "VOLV-B:s marginal" inte delas. */
  const prefixed = text.match(/^([^\s,:]+)\s*[,:]\s+(.+)$/s);
  if (prefixed && findTickersInText(prefixed[1]).length > 0) {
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
}

export type ClarifyReason = "no-company" | "multiple" | "filter-conflict" | "no-question";

export type QuestionRoute =
  | { action: "ask"; ticker: string; question: string; followUp: boolean }
  | { action: "clarify"; reason: ClarifyReason; tickers: string[]; question: string };

/** Avgör om frågan kan ställas direkt, och till vilket bolag, eller om
    användaren först måste förtydliga. Gissar aldrig mellan flera bolag. */
export function routeQuestion(raw: string, { locked, last, pending }: QuestionContext): QuestionRoute {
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
    tickers: KNOWN_COMPANIES.map((c) => c.ticker),
    question,
  };
}
