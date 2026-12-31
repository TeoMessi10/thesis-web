"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import AnswerText from "@/components/AnswerText";
import KeyFigures from "@/components/KeyFigures";
import ReportPending from "@/components/ReportPending";
import { citedPages, parseAnswer } from "@/lib/answer";

const ML = "font-mono text-[10px] font-medium uppercase tracking-[.16em]";

export interface Exchange {
  id: number;
  question: string;
  ticker: string;
  companyName: string;
  /** Bolaget ärvdes från föregående fråga i stället för att nämnas. */
  followUp: boolean;
  /** `null` medan svaret hämtas, "no-report" när bolaget saknar indexerad rapport. */
  result: { answer: string; pages: number[]; truncated?: boolean } | { error: string } | "no-report" | null;
}

function Answer({ answer, pages, truncated }: { answer: string; pages: number[]; truncated?: boolean }) {
  const blocks = useMemo(() => parseAnswer(answer), [answer]);
  const cited = useMemo(() => citedPages(blocks), [blocks]);
  const [activePage, setActivePage] = useState<number | null>(null);
  const chipsRef = useRef<HTMLDivElement>(null);

  const toggle = (page: number) => setActivePage((current) => (current === page ? null : page));

  return (
    <div className="px-8 pb-7 pt-6 max-[640px]:px-5">
      <AnswerText
        blocks={blocks}
        sources={pages}
        activePage={activePage}
        onCite={(page) => {
          toggle(page);
          chipsRef.current?.scrollIntoView({ block: "nearest" });
        }}
      />
      {truncated && (
        <p className="mt-5 text-[12.5px] text-mute">
          Svaret blev för långt och har kortats. Ställ en mer avgränsad fråga för att få med allt.
        </p>
      )}
      {pages.length > 0 && (
        <div ref={chipsRef} className="mt-6 flex scroll-mb-8 flex-wrap items-center gap-2">
          <span className={`${ML} mr-1 text-mute`}>Källor i rapporten</span>
          {pages.map((page) =>
            cited.has(page) ? (
              <button
                key={page}
                type="button"
                onClick={() => toggle(page)}
                aria-pressed={activePage === page}
                aria-label={`Markera påståenden från sida ${page}`}
                className={`rounded-full border px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[.14em] transition-colors duration-200 ${
                  activePage === page
                    ? "border-verm bg-verm text-ink"
                    : "border-[rgba(255,79,46,.35)] bg-[rgba(255,79,46,.05)] text-verm hover:bg-[rgba(255,79,46,.16)]"
                }`}
              >
                s. {page}
              </button>
            ) : (
              <span
                key={page}
                title="Underlag som svaret inte citerar direkt"
                className="rounded-full border border-hair px-3.5 py-1.5 font-mono text-[10px] uppercase tracking-[.14em] text-mute"
              >
                s. {page}
              </span>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export default function AnswerCard({
  exchange,
  showCompany,
  showFigures,
  onRetry,
}: {
  exchange: Exchange;
  /** Badge och länk till bolagssidan — onödigt när man redan är där. */
  showCompany: boolean;
  showFigures: boolean;
  onRetry: () => void;
}) {
  const { question, ticker, companyName, followUp, result } = exchange;
  const noReport = result === "no-report";

  return (
    <article className="animate-rise overflow-hidden rounded-[18px] border border-hair-2 bg-[linear-gradient(170deg,#1A1610,#110E09)] motion-reduce:animate-none">
      <header className="border-b border-hair px-8 py-5 max-[640px]:px-5">
        {showCompany && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="rounded-full border border-[rgba(201,160,99,.4)] bg-[rgba(201,160,99,.07)] px-3 py-1 font-mono text-[11px] text-brass">
                Identifierat bolag: {companyName} ({ticker})
              </span>
              {followUp && <span className="text-[12px] text-mute">från föregående fråga</span>}
            </span>
            {!noReport && (
              <Link
                href={`/${ticker}`}
                className="font-mono text-[11px] text-ivory-2 transition-colors duration-300 hover:text-verm"
              >
                Öppna bolagssida →
              </Link>
            )}
          </div>
        )}
        <h2 className="font-serif text-[20px] font-bold leading-[1.35] [overflow-wrap:anywhere]">{question}</h2>
      </header>

      {result === null && (
        <div className="flex items-center gap-3 px-8 py-7 text-[14px] text-mute max-[640px]:px-5">
          <span className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <i
                key={i}
                className="h-1.5 w-1.5 animate-think rounded-full bg-verm motion-reduce:animate-none"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </span>
          Läser rapporten från {companyName}…
        </div>
      )}

      {noReport && (
        <div className="px-8 py-7 max-[640px]:px-5">
          <ReportPending as="h3" name={companyName} />
        </div>
      )}

      {result && !noReport && "error" in result && (
        <div role="alert" className="flex flex-wrap items-center gap-x-5 gap-y-3 px-8 py-6 text-[14px] text-verm max-[640px]:px-5">
          {result.error}
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-hair-2 px-4 py-1.5 font-mono text-[11px] text-ivory transition-colors duration-300 hover:border-ivory-2"
          >
            Försök igen
          </button>
        </div>
      )}

      {result && !noReport && "answer" in result && <Answer {...result} />}

      {showFigures && !noReport && <KeyFigures ticker={ticker} />}
    </article>
  );
}
