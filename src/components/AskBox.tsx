"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import AnswerCard, { type Exchange } from "@/components/AnswerCard";
import ReportPending from "@/components/ReportPending";
import { askCompany } from "@/lib/api";
import {
  findCompany,
  routeOnCompanyPage,
  routeQuestion,
  type ClarifyReason,
  type QuestionRoute,
} from "@/lib/companies";
import type { CompanyListItem } from "@/lib/types";

const PLACEHOLDER =
  "Fråga om vilket bolag som helst — t.ex. ”Vilka är de största riskerna i Volvos senaste rapport?” eller ”Hur utvecklades Ericssons rörelsemarginal?”";

const SUGGESTIONS = [
  "Vilka är de största riskerna i Volvos senaste rapport?",
  "Hur utvecklades Ericssons rörelsemarginal?",
  "Vad driver Evolutions tillväxt?",
  "Vad säger Volvos VD om efterfrågan framåt?",
  "Hur starkt är Ericssons kassaflöde?",
];

/* När bolaget redan är valt behöver frågorna inte nämna det. */
const COMPANY_SUGGESTIONS = [
  "Vad var det viktigaste i senaste rapporten?",
  "Vilka risker lyfter ledningen fram?",
  "Hur utvecklades marginalen jämfört med förra kvartalet?",
  "Vad sa VD:n om framtiden?",
];

const PILL =
  "rounded-full border border-hair px-[17px] py-2 text-left text-[13.5px] text-ivory-2 transition-[border-color,color,background] duration-300 hover:border-verm hover:bg-[rgba(255,79,46,.07)] hover:text-ivory disabled:pointer-events-none disabled:opacity-40";

type Clarification = Extract<QuestionRoute, { action: "clarify" }>;

const companyName = (ticker: string) => findCompany(ticker)?.name ?? ticker;

/** Bolagssidan, där frågan ställs direkt vid laddning. */
const companyPageHref = (ticker: string, question: string) =>
  question ? `/${ticker}?${new URLSearchParams({ q: question })}` : `/${ticker}`;

/* Så många bolag räknas upp i löptext innan antalet anges i stället. */
const MAX_LISTED = 6;

/** `pageCompany` är bolaget på bolagssidan. På dashboarden är det null. */
function clarifyText({ reason, tickers }: Clarification, pageCompany: string | null): { title: string; body: string } {
  if (pageCompany && reason === "filter-conflict") {
    return {
      title: "Frågan nämner ett annat bolag",
      body: `Den här sidan svarar bara utifrån rapporten från ${pageCompany}. Vilket bolag gäller frågan?`,
    };
  }
  const names = new Intl.ListFormat("sv", { type: "conjunction" }).format(tickers.map(companyName));
  const indexed =
    tickers.length > MAX_LISTED ? `rapporter från ${tickers.length} bolag` : `rapporter från ${names}`;
  const texts: Record<ClarifyReason, { title: string; body: string }> = {
    "no-company": {
      title: "Vilket bolag gäller frågan?",
      body: `Välj ett bolag nedan eller nämn det i frågan. Just nu finns ${indexed} indexerade.`,
    },
    multiple: {
      title: "Frågan nämner flera bolag",
      body: `Jag hittade ${names}, men kan svara om ett bolag i taget. Vilket vill du börja med?`,
    },
    "filter-conflict": {
      title: "Frågan nämner ett annat bolag än filtret",
      body: `Filtret är låst till ${companyName(tickers[0])}. Vilket bolag gäller frågan?`,
    },
    "no-question": {
      title: `Vad vill du veta om ${names}?`,
      body: "Skriv din fråga ovan eller välj ett förslag.",
    },
  };
  return texts[reason];
}

function CompanyOptions({ label, companies }: { label: string; companies: CompanyListItem[] }) {
  if (companies.length === 0) return null;
  return (
    <optgroup label={label}>
      {companies.map((c) => (
        <option key={c.ticker} value={c.ticker}>
          {c.name} ({c.ticker})
        </option>
      ))}
    </optgroup>
  );
}

interface AskBoxProps {
  /** Låser rutan till ett bolag (bolagssidan). Utan det identifieras bolaget ur frågan. */
  company?: { ticker: string; name: string };
  /** Valbara bolag i arbetsytan. Behövs inte när rutan är låst till ett bolag. */
  companies?: CompanyListItem[];
  /** Förvalt bolag i filtret. */
  initialTicker?: string | null;
  /** Ställs automatiskt en gång vid laddning. */
  initialQuestion?: string;
}

/** AI-frågerutan med svar. Delas av arbetsytan (/dashboard) och bolagssidan. */
export default function AskBox({
  company,
  companies = [],
  initialTicker = null,
  initialQuestion,
}: AskBoxProps) {
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<string | null>(initialTicker);
  const [last, setLast] = useState<string | null>(null);
  const [exchanges, setExchanges] = useState<Exchange[]>([]); // nyast först
  const [clarification, setClarification] = useState<Clarification | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const nextId = useRef(0);
  const askedInitial = useRef(false);

  const loading = exchanges.some((e) => e.result === null);
  const lockedTicker = company?.ticker ?? filter;
  const withReports = companies.filter((c) => c.has_reports);
  const withoutReports = companies.filter((c) => !c.has_reports);
  const lacksReport = (ticker: string | null) => withoutReports.some((c) => c.ticker === ticker);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function fetchAnswer(id: number, ticker: string, question: string) {
    let result: Exchange["result"];
    try {
      const res = await askCompany(ticker, question);
      const pages = [...new Set(res.sources.map((s) => s.page_number))].sort((a, b) => a - b);
      result = { answer: res.answer, pages, truncated: res.truncated };
    } catch (e) {
      /* fetch kastar TypeError ("Failed to fetch") när backend inte går att nå. */
      const error =
        e instanceof Error && !(e instanceof TypeError)
          ? e.message.replace(/[^.!?]$/, "$&.")
          : "Kunde inte nå analysmotorn. Kontrollera anslutningen.";
      result = { error };
    }
    setExchanges((prev) => prev.map((e) => (e.id === id ? { ...e, result } : e)));
  }

  function ask(ticker: string, question: string, followUp = false) {
    const id = nextId.current++;
    const name = company?.name ?? companyName(ticker);
    setText("");
    setClarification(null);
    setLast(ticker);
    const result = lacksReport(ticker) ? "no-report" : null;
    setExchanges((prev) => [{ id, question, ticker, companyName: name, followUp, result }, ...prev]);
    if (!result) fetchAnswer(id, ticker, question);
  }

  function submit(raw: string) {
    const question = raw.trim();
    if (!question || loading) return;
    const pending = clarification?.question || null;
    const route = company
      ? routeOnCompanyPage(question, company.ticker, pending)
      : routeQuestion(question, {
          locked: filter,
          last,
          pending,
          available: withReports.map((c) => c.ticker),
        });
    if (route.action === "ask") {
      if (filter) setFilter(route.ticker);
      ask(route.ticker, route.question, route.followUp);
      return;
    }
    if (route.reason === "no-question") {
      if (lacksReport(route.tickers[0])) {
        ask(route.tickers[0], question);
        return;
      }
      setLast(route.tickers[0]);
      if (filter) setFilter(route.tickers[0]);
      setText("");
      inputRef.current?.focus();
    }
    setClarification(route);
  }

  function retry(exchange: Exchange) {
    if (loading) return;
    setExchanges((prev) => prev.map((e) => (e.id === exchange.id ? { ...e, result: null } : e)));
    fetchAnswer(exchange.id, exchange.ticker, exchange.question);
  }

  function chooseCompany(ticker: string) {
    if (!clarification) return;
    if (clarification.reason === "filter-conflict" && !company) setFilter(ticker);
    ask(ticker, clarification.question);
  }

  useEffect(() => {
    const q = initialQuestion?.trim();
    if (askedInitial.current || !q) return;
    askedInitial.current = true;
    submit(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  const suggestions = lockedTicker ? COMPANY_SUGGESTIONS : SUGGESTIONS;
  const clarify = clarification && clarifyText(clarification, company?.name ?? null);

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(text);
        }}
        className="rounded-[18px] border border-hair-2 bg-[linear-gradient(170deg,#1A1610,#110E09)] shadow-[0_30px_80px_rgba(0,0,0,.4)] transition-[border-color,box-shadow] duration-300 focus-within:border-[rgba(255,79,46,.55)] focus-within:shadow-[0_0_0_4px_rgba(255,79,46,.08),0_30px_80px_rgba(0,0,0,.4)]"
      >
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit(text);
            }
          }}
          rows={company ? 3 : 4}
          placeholder={company ? `Ställ en fråga om ${company.name}…` : PLACEHOLDER}
          aria-label={company ? `Ställ en fråga om ${company.name}` : "Ställ en fråga om ett bolag"}
          className="field-sizing-content block max-h-[320px] min-h-[112px] w-full resize-none bg-transparent px-7 pb-3 pt-6 text-[17px] leading-[1.6] text-ivory outline-none placeholder:text-mute max-[640px]:min-h-[150px] max-[640px]:px-5 max-[640px]:pt-5 max-[640px]:text-[16px]"
        />
        <div className="flex items-center justify-between gap-4 px-4 pb-4">
          {company ? (
            <span className="pl-3 text-[12.5px] text-mute">Svar med sidhänvisning till senaste rapporten</span>
          ) : (
            <label
              className={`relative rounded-full border font-mono text-[12px] transition-colors duration-300 focus-within:border-verm ${
                filter
                  ? "border-[rgba(201,160,99,.5)] bg-[rgba(201,160,99,.08)] text-brass"
                  : "border-hair-2 text-ivory-2 hover:border-ivory-2"
              }`}
            >
              <span className="sr-only">Lås frågan till ett bolag (valfritt)</span>
              <select
                value={filter ?? ""}
                onChange={(e) => {
                  setFilter(e.target.value || null);
                  setClarification(null);
                }}
                className="max-w-[240px] cursor-pointer appearance-none truncate bg-transparent py-2 pl-4 pr-9 outline-none [&_optgroup]:bg-ink-3 [&_optgroup]:text-mute [&_option]:bg-ink-3 [&_option]:text-ivory"
              >
                <option value="">Alla bolag (auto)</option>
                <CompanyOptions label="Med rapport" companies={withReports} />
                <CompanyOptions label="Rapport kommer snart" companies={withoutReports} />
              </select>
              <span aria-hidden="true" className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2">
                ▾
              </span>
            </label>
          )}
          <button
            type="submit"
            disabled={loading || !text.trim()}
            className="flex h-11 shrink-0 items-center gap-2.5 rounded-[10px] bg-verm px-5 font-mono text-[12px] font-bold uppercase tracking-[.12em] text-ink transition-[background,box-shadow,opacity] duration-300 hover:bg-[#FF6044] hover:shadow-[0_6px_24px_rgba(255,79,46,.4)] disabled:opacity-35 disabled:hover:bg-verm disabled:hover:shadow-none"
          >
            Fråga <span aria-hidden="true">→</span>
          </button>
        </div>
      </form>

      {!company && !filter && last && !clarification && (
        <p className="mt-3 px-2 text-[12.5px] text-mute">
          Följdfrågor gäller <span className="text-ivory-2">{companyName(last)}</span> tills du nämner ett annat bolag.
        </p>
      )}

      <div aria-live="polite">
        {clarification && clarify && (
          <section className="mt-6 animate-rise rounded-[18px] border border-[rgba(201,160,99,.4)] bg-[rgba(201,160,99,.05)] px-8 py-6 motion-reduce:animate-none max-[640px]:px-5">
            <h2 className="font-serif text-[20px] font-bold">{clarify.title}</h2>
            <p className="mb-4 mt-1.5 text-[14px] text-ivory-2">{clarify.body}</p>
            <div className="flex flex-wrap gap-2.5">
              {clarification.reason === "no-question"
                ? COMPANY_SUGGESTIONS.map((s) => (
                    <button key={s} type="button" onClick={() => ask(clarification.tickers[0], s)} className={PILL}>
                      {s}
                    </button>
                  ))
                : clarification.tickers.map((t) => {
                    const label = (
                      <>
                        {t === company?.ticker ? company.name : companyName(t)}{" "}
                        <span className="ml-1 font-mono text-[11px] text-mute">{t}</span>
                      </>
                    );
                    if (!company || t === company.ticker) {
                      /* Utan fråga (bara ett bolagsnamn) finns inget att ställa här. */
                      return clarification.question ? (
                        <button key={t} type="button" onClick={() => chooseCompany(t)} className={PILL}>
                          {label}
                        </button>
                      ) : null;
                    }
                    return (
                      <Link key={t} href={companyPageHref(t, clarification.question)} className={PILL}>
                        {label} <span aria-hidden="true">→</span>
                      </Link>
                    );
                  })}
            </div>
          </section>
        )}

        {exchanges.length > 0 && (
          <div className="mt-6 space-y-6">
            {exchanges.map((exchange, i) => (
              <AnswerCard
                key={exchange.id}
                exchange={exchange}
                showCompany={!company}
                showFigures={!company && exchanges[i - 1]?.ticker !== exchange.ticker}
                onRetry={() => retry(exchange)}
              />
            ))}
          </div>
        )}
      </div>

      {exchanges.length === 0 && !clarification && filter && lacksReport(filter) && (
        <section className="mt-6 rounded-[18px] border border-hair-2 px-8 py-6 max-[640px]:px-5">
          <ReportPending as="h2" name={companyName(filter)} />
        </section>
      )}

      {exchanges.length === 0 && !clarification && !lacksReport(filter) && (
        <div className="mt-6 flex flex-wrap gap-2.5">
          {suggestions.map((s) => (
            <button key={s} type="button" onClick={() => submit(s)} className={PILL}>
              {s}
            </button>
          ))}
        </div>
      )}

      {!company && (
        <nav aria-label="Bolag" className="mt-16 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-hair pt-6 text-[13px] text-mute">
          <span>Eller utforska ett bolag direkt (valfritt)</span>
          {withReports.map((c) => (
            <Link key={c.ticker} href={`/${c.ticker}`} className="text-ivory-2 transition-colors duration-300 hover:text-verm">
              {c.name}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
