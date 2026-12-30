import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import AskAiAction from "@/components/AskAiAction";
import Footer from "@/components/Footer";
import MetricValue from "@/components/MetricValue";
import { getCompanies, getMetrics } from "@/lib/api";
import { createLimiter, type Limiter } from "@/lib/limit";
import { groupMetrics, METRIC_COLUMNS } from "@/lib/metrics";
import { requireUser } from "@/lib/supabase/server";
import type { CompanyListItem, MetricsResponse } from "@/lib/types";

export const metadata: Metadata = { title: "Bolag — Thesis" };

/* Varje ocachad hämtning är ett Claude-anrop i backend — ställ dem i kö i
   stället för att starta ett per bolag samtidigt. */
const MAX_PARALLEL_METRICS = 5;

const HEAD = "px-4 py-4 text-left font-mono text-[10px] font-medium uppercase tracking-[.14em] text-mute";
const ROW =
  "border-t border-hair align-top max-[900px]:block max-[900px]:px-5 max-[900px]:py-5 max-[900px]:first:border-t-0";
const CELL =
  "px-4 py-6 max-[900px]:flex max-[900px]:items-baseline max-[900px]:justify-between max-[900px]:gap-5 max-[900px]:px-0 max-[900px]:py-2";

function CompanyRow({
  company,
  quarter = company.latest_period,
  children,
}: {
  company: CompanyListItem;
  quarter?: string | null;
  children: React.ReactNode;
}) {
  return (
    <tr className={ROW}>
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
          {quarter && ` · ${quarter}`}
        </span>
      </th>
      {children}
      <td className="py-6 pl-4 pr-7 text-right max-[900px]:block max-[900px]:p-0 max-[900px]:pt-4 max-[900px]:text-left">
        <AskAiAction company={company} />
      </td>
    </tr>
  );
}

function MessageCell({ children }: { children: React.ReactNode }) {
  return (
    <td
      colSpan={METRIC_COLUMNS.length}
      className="px-4 py-7 text-[13.5px] text-mute max-[900px]:block max-[900px]:px-0 max-[900px]:py-2"
    >
      {children}
    </td>
  );
}

async function MetricsRow({ company, limit }: { company: CompanyListItem; limit: Limiter }) {
  let res: MetricsResponse | null = null;
  try {
    res = await limit(() => getMetrics(company.ticker));
  } catch {
    // Raden visar ett meddelande i stället — övriga bolag påverkas inte.
  }

  if (!res || res.metrics.length === 0) {
    return (
      <CompanyRow company={company}>
        <MessageCell>Nyckeltalen kunde inte hämtas just nu.</MessageCell>
      </CompanyRow>
    );
  }

  const { columns, rest } = groupMetrics(res.metrics);
  return (
    <>
      <CompanyRow company={company} quarter={res.quarter ?? company.latest_period}>
        {METRIC_COLUMNS.map(({ label }, i) => {
          const metric = columns[i];
          return (
            <td key={label} className={CELL}>
              <span className="hidden text-[13px] text-ivory-2 max-[900px]:inline">{label}</span>
              {metric ? (
                <span className="block max-[900px]:text-right">
                  <span className="whitespace-nowrap font-mono text-[15px] font-bold text-ivory">
                    <MetricValue value={metric.value} unit={metric.unit} />
                  </span>
                  {metric.label.toLowerCase() !== label.toLowerCase() && (
                    <span className="mt-0.5 block text-[11.5px] leading-[1.4] text-mute">{metric.label}</span>
                  )}
                  <span className="mt-0.5 block font-mono text-[10px] text-verm">s. {metric.page_number}</span>
                </span>
              ) : (
                <span className="text-mute" title="Finns inte bland de extraherade nyckeltalen">
                  —
                </span>
              )}
            </td>
          );
        })}
      </CompanyRow>
      {rest.length > 0 && (
        <tr className="max-[900px]:block">
          <td className="max-[900px]:hidden" />
          <td
            colSpan={METRIC_COLUMNS.length + 1}
            className="px-4 pb-6 text-[12.5px] text-mute max-[900px]:block max-[900px]:px-5"
          >
            Övrigt i rapporten:{" "}
            {rest.map((m, i) => (
              <span key={`${m.label}-${i}`} className="mr-5 inline-block">
                {m.label}{" "}
                <span className="font-mono text-ivory-2">
                  <MetricValue value={m.value} unit={m.unit} />
                </span>{" "}
                <span className="font-mono text-[10px] text-verm">s. {m.page_number}</span>
              </span>
            ))}
          </td>
        </tr>
      )}
    </>
  );
}

export default async function CompaniesPage() {
  await requireUser();

  const companies = await getCompanies();
  const withReports = companies.filter((c) => c.has_reports);
  const withoutReports = companies.filter((c) => !c.has_reports);
  const limit = createLimiter(MAX_PARALLEL_METRICS);

  return (
    <>
      <main className="mx-auto min-h-[calc(100vh-120px)] max-w-wrap px-12 pb-24 pt-[132px] max-[1100px]:px-8 max-[900px]:pt-[160px] max-[640px]:px-5">
        <h1 className="mb-3 font-serif text-[clamp(36px,5vw,56px)] font-extrabold leading-[1.06] tracking-[-.014em]">
          Bolag
        </h1>
        <p className="mb-9 max-w-[640px] text-[15.5px] text-ivory-2">
          Nyckeltal ur varje bolags senaste rapport. Värden och enheter visas exakt som bolaget anger dem och är inte
          omräknade, så kontrollera enheten innan du jämför.
        </p>

        <div className="overflow-hidden rounded-[18px] border border-hair bg-[rgba(242,234,219,.018)]">
          <table className="w-full border-collapse max-[900px]:block">
            <thead className="max-[900px]:hidden">
              <tr>
                <th scope="col" className={`${HEAD} pl-7`}>
                  Bolag
                </th>
                {METRIC_COLUMNS.map(({ label }) => (
                  <th key={label} scope="col" className={HEAD}>
                    {label}
                  </th>
                ))}
                <th scope="col" className={HEAD}>
                  <span className="sr-only">Fråga AI:n</span>
                </th>
              </tr>
            </thead>
            <tbody className="max-[900px]:block">
              {/* Första extraktionen per bolag tar några sekunder — strömma raderna var för sig. */}
              {withReports.map((company) => (
                <Suspense
                  key={company.ticker}
                  fallback={
                    <CompanyRow company={company}>
                      <MessageCell>Hämtar nyckeltal…</MessageCell>
                    </CompanyRow>
                  }
                >
                  <MetricsRow company={company} limit={limit} />
                </Suspense>
              ))}
              {withoutReports.map((company) => (
                <CompanyRow key={company.ticker} company={company}>
                  <MessageCell>Nyckeltalen visas när bolagets senaste rapport är inläst.</MessageCell>
                </CompanyRow>
              ))}
            </tbody>
          </table>
        </div>
      </main>
      <Footer />
    </>
  );
}
