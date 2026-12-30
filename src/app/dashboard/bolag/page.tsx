import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AskAiAction from "@/components/AskAiAction";
import Footer from "@/components/Footer";
import PriceChange from "@/components/PriceChange";
import { getCompanies } from "@/lib/api";
import { getOmxs30Snapshot } from "@/lib/market";
import type { StockQuote } from "@/lib/stock-quote";
import { requireUser } from "@/lib/supabase/server";
import type { CompanyListItem } from "@/lib/types";

export const metadata: Metadata = { title: "Bolag — Thesis" };

const PERIODS = [
  { key: "pct_1d", label: "Idag" },
  { key: "pct_1m", label: "1 månad" },
  { key: "pct_1y", label: "1 år" },
] as const;

const HEAD = "whitespace-nowrap px-4 py-4 font-mono text-[10px] font-medium uppercase tracking-[.14em] text-mute";

function CompanyRow({ company, quote }: { company: CompanyListItem; quote?: StockQuote }) {
  return (
    <tr className="border-t border-hair max-[900px]:block max-[900px]:px-5 max-[900px]:py-5 max-[900px]:first:border-t-0">
      <th
        scope="row"
        className="py-6 pl-7 pr-4 text-left font-normal max-[900px]:block max-[900px]:p-0 max-[900px]:pb-3"
      >
        <Link
          href={`/${company.ticker}`}
          className="font-serif text-[20px] font-bold leading-[1.25] transition-colors duration-300 hover:text-verm"
        >
          {company.name}
        </Link>
        <span className="mt-1 block font-mono text-[11px] text-mute">
          {company.ticker}
          {company.latest_period && ` · ${company.latest_period}`}
        </span>
      </th>
      {PERIODS.map(({ key, label }) => (
        <td
          key={key}
          className="whitespace-nowrap px-4 py-6 text-right font-mono text-[15px] font-bold tabular-nums max-[900px]:flex max-[900px]:items-baseline max-[900px]:justify-between max-[900px]:gap-5 max-[900px]:px-0 max-[900px]:py-2"
        >
          <span className="hidden font-sans text-[13px] font-normal text-ivory-2 max-[900px]:inline">{label}</span>
          <PriceChange value={quote?.[key]} />
        </td>
      ))}
      <td className="py-6 pl-4 pr-7 text-right max-[900px]:block max-[900px]:p-0 max-[900px]:pt-4 max-[900px]:text-left">
        <AskAiAction company={company} />
      </td>
    </tr>
  );
}

async function CompaniesTable() {
  const [companies, { quotes }] = await Promise.all([getCompanies(), getOmxs30Snapshot()]);
  /* Bolag med inläst rapport först: det är dem man kan fråga AI:n om. */
  const ordered = [...companies.filter((c) => c.has_reports), ...companies.filter((c) => !c.has_reports)];

  return (
    <div className="overflow-hidden rounded-[18px] border border-hair bg-[rgba(242,234,219,.018)]">
      <table className="w-full border-collapse max-[900px]:block">
        <caption className="sr-only">Bolagens kursutveckling i procent</caption>
        <thead className="max-[900px]:hidden">
          <tr>
            <th scope="col" className={`${HEAD} pl-7 text-left`}>
              Bolag
            </th>
            {PERIODS.map(({ key, label }) => (
              <th key={key} scope="col" className={`${HEAD} text-right`}>
                {label}
              </th>
            ))}
            <th scope="col" className={HEAD}>
              <span className="sr-only">Fråga AI:n</span>
            </th>
          </tr>
        </thead>
        <tbody className="max-[900px]:block">
          {ordered.map((company) => (
            <CompanyRow key={company.ticker} company={company} quote={quotes[company.ticker]} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function CompaniesPage() {
  await requireUser();

  return (
    <>
      <main className="mx-auto min-h-[calc(100vh-120px)] max-w-wrap px-12 pb-24 pt-[132px] max-[1100px]:px-8 max-[900px]:pt-[160px] max-[640px]:px-5">
        <h1 className="mb-3 font-serif text-[clamp(36px,5vw,56px)] font-extrabold leading-[1.06] tracking-[-.014em]">
          Bolag
        </h1>
        <p className="mb-9 max-w-[640px] text-[15.5px] text-ivory-2">
          Bolagens kursutveckling på aktiemarknaden idag, på 1 månad och på 1 år. Förändringen är ren kursutveckling,
          utan utdelningar.
        </p>
        {/* Kurserna kan ta några sekunder när cachen är tom. */}
        <Suspense
          fallback={
            <p
              role="status"
              className="rounded-[18px] border border-hair bg-[rgba(242,234,219,.018)] px-7 py-16 text-center text-[14px] text-mute"
            >
              Hämtar kursutveckling…
            </p>
          }
        >
          <CompaniesTable />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
