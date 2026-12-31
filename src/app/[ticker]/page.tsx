import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/supabase/server";
import Footer from "@/components/Footer";
import TerrainCanvas from "@/components/TerrainCanvas";
import CompanyMissing from "@/components/CompanyMissing";
import CompanyPrice from "@/components/CompanyPrice";
import PriceHistoryPanel from "@/components/PriceHistoryPanel";
import AskBox from "@/components/AskBox";
import MetricValue from "@/components/MetricValue";
import ReportPending from "@/components/ReportPending";

/* ⚠️ BEHÅLL — befintliga API-anrop och typer. Designen byter ALDRIG ut detta. */
import { getMetrics } from "@/lib/api";
import { findCompanyByTicker } from "@/lib/company-lookup";
import { CompanyListItem, MetricsResponse } from "@/lib/types";
import { getCompanyHistory } from "@/lib/market";
import { DEFAULT_PERIOD } from "@/lib/price-history";

const ML = "font-mono text-[11px] font-medium uppercase tracking-[.2em]";

/** Fälten designen ritar. Mappa vår datatyp hit i adapt() — inte tvärtom. */
interface CompanyView {
  name: string;
  ticker: string;
  listing: string;
  sector: string;
  quarter: string;
  summary: string[]; // stycken; första bokstaven blir dropcap
  sources: { label: string; href?: string }[];
  quote?: { text: string; by: string; role: string; cite: string };
  risks: { h: string; p: string }[];
  opps: { h: string; p: string }[];
  /* Nyckeltal ur rapporten — exakta värden med sidhänvisning. */
  metrics: { label: string; value: string; unit: string | null; page: number }[];
  metricsQuarter: string | null;
}

/* TODO(koppla): enda stället att ändra när backend levererar fler fält
   (sammanfattning från company_summaries, nyckeltal...).
   Sektioner utan data döljs automatiskt i renderingen nedan.
   Pris och graf hämtas av CompanyPrice och CompanyChart (Yahoo, server-side).
   Nyckeltalen extraheras ur rapporten av backend — med sidhänvisning. */
function adapt(c: CompanyListItem, metricsRes: MetricsResponse | null): CompanyView {
  return {
    name: c.name,
    ticker: c.ticker,
    listing: "OMXS",
    sector: c.sector ?? "—",
    quarter: "", // TODO(koppla): från company_summaries-endpoint
    summary: [], // TODO(koppla): AI-sammanfattningen — visas automatiskt när den finns
    sources: [],
    quote: undefined,
    risks: [],
    opps: [],
    metrics: (metricsRes?.metrics ?? []).map((m) => ({
      label: m.label,
      value: m.value,
      unit: m.unit,
      page: m.page_number,
    })),
    metricsQuarter: metricsRes?.quarter ?? null,
  };
}

async function CompanyChart({ ticker, name }: { ticker: string; name: string }) {
  const history = await getCompanyHistory(ticker, DEFAULT_PERIOD);
  return <PriceHistoryPanel ticker={ticker} name={name} initial={history} />;
}

interface PageProps {
  params: Promise<{ ticker: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}

export async function generateMetadata({ params }: Pick<PageProps, "params">): Promise<Metadata> {
  const { ticker } = await params;
  const company = await findCompanyByTicker(ticker).catch(() => null);
  return { title: company ? `${company.name} (${company.ticker}) — Thesis` : "Bolag saknas — Thesis" };
}

export default async function CompanyPage({ params, searchParams }: PageProps) {
  /* AI-funktionaliteten (analys + Q&A) kräver inloggning. */
  await requireUser();

  /* params/searchParams är Promises i nya App Router — måste awaitas.
     ?q= kommer från sökfältet och ställs automatiskt i AskBox. */
  const { ticker } = await params;
  const { q } = await searchParams;
  const initialQuestion = Array.isArray(q) ? q[0] : q;

  let company: CompanyListItem | null;
  try {
    company = await findCompanyByTicker(ticker);
  } catch {
    return <CompanyMissing title="Bolaget kunde inte hämtas just nu" />;
  }
  /* Måste ske före första <Suspense>: när svaret börjat strömma är statuskoden redan 200. */
  if (!company) notFound();
  if (company.ticker !== ticker) {
    const query = initialQuestion ? `?${new URLSearchParams({ q: initialQuestion })}` : "";
    permanentRedirect(`/${company.ticker}${query}`);
  }

  /* Nyckeltal extraherade ur rapporten (backend). Misslyckas hämtningen döljs panelen. */
  const v = adapt(company, company.has_reports ? await getMetrics(company.ticker).catch(() => null) : null);

  const hasEditorial = v.summary.length > 0 || v.quote || v.risks.length > 0 || v.opps.length > 0;

  const [first, ...restOfFirst] = v.summary[0] ?? "";
  const firstRest = restOfFirst.join("");

  return (
    <main className="pt-[68px] max-[900px]:pt-[116px]">
      {/* ===== Sidhuvud med graverat kurslandskap ===== */}
      <section className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[440px] opacity-45">
          <TerrainCanvas />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[440px] bg-[linear-gradient(180deg,rgba(13,11,8,.35)_0%,rgba(13,11,8,.1)_45%,#0D0B08_96%)]"
        />

        <div className="mx-auto max-w-wrap px-12 pb-[58px] pt-[54px] max-[1100px]:px-8 max-[640px]:px-5">
          <div className={`${ML} mb-[26px] text-mute`}>
            <Link href="/dashboard" className="transition-colors duration-300 hover:text-ivory">
              Analys &amp; AI
            </Link>
            &nbsp;&nbsp;/&nbsp;&nbsp;{v.sector}&nbsp;&nbsp;/&nbsp;&nbsp;
            <span className="text-ivory-2">{v.name}</span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-7 max-[640px]:flex-col max-[640px]:items-start">
            <div>
              <h1 className="font-serif text-[clamp(40px,5.4vw,64px)] font-extrabold leading-none tracking-[-.015em]">
                {v.name}
              </h1>
              <div className={`${ML} mt-3.5 text-mute`}>
                {v.ticker}&nbsp;&nbsp;·&nbsp;&nbsp;{v.listing}&nbsp;&nbsp;·&nbsp;&nbsp;{v.sector}
              </div>
            </div>
            {/* Kurserna kan ta några sekunder när cachen är tom. */}
            <Suspense
              fallback={
                <p role="status" className="text-[13px] text-mute">
                  Hämtar kurs…
                </p>
              }
            >
              <CompanyPrice ticker={v.ticker} />
            </Suspense>
          </div>
        </div>
      </section>

      {/* ===== AI-samtalet (huvudnumret) + rapportdata sida vid sida ===== */}
      <div className="mx-auto max-w-wrap px-12 pb-[110px] max-[1100px]:px-8 max-[640px]:px-5">
        <div className="grid grid-cols-[1.6fr_1fr] gap-12 max-[1100px]:grid-cols-1">
          {/* Vänster: själva AI:t + redaktionellt material under */}
          <div className="min-w-0">
            {/* ⚠️ BEHÅLL — AskBox med askCompany-logiken. */}
            {company.has_reports ? (
              <AskBox
                key={`${v.ticker}|${initialQuestion}`}
                company={{ ticker: v.ticker, name: v.name }}
                initialQuestion={initialQuestion}
              />
            ) : (
              <section className="rounded-[18px] border border-hair-2 px-8 py-6 max-[640px]:px-5">
                <ReportPending as="h2" name={v.name} />
              </section>
            )}

            {hasEditorial && (
              <article className="mt-12 border-t border-hair pt-12">
              {v.summary.length > 0 && (
                <>
                  <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[rgba(255,79,46,.4)] bg-[rgba(255,79,46,.06)] px-[15px] py-[7px] font-mono text-[10px] uppercase tracking-[.2em] text-verm">
                    <span className="inline-block animate-spinSlow motion-reduce:animate-none">✦</span> AI-analys
                  </div>
                  <h2 className="mb-5 font-serif text-[27px] font-bold">
                    Sammanfattning
                    {v.quarter && (
                      <>
                        <span className="mx-2 text-[20px] font-normal text-mute">·</span>
                        {v.quarter}
                      </>
                    )}
                  </h2>

                  <div className="max-w-[620px] text-[15px] text-ivory-2">
                    <span className="float-left pr-3.5 pt-2 font-serif text-[74px] font-extrabold leading-[.78] text-verm">
                      {first}
                    </span>
                    <p>{firstRest}</p>
                    {v.summary.slice(1).map((p, i) => (
                      <p key={i} className="mt-4">{p}</p>
                    ))}
                  </div>

                  {v.sources.length > 0 && (
                    <div className="mt-6 flex flex-wrap items-center gap-3.5">
                      {v.sources.map((s, i) => (
                        <span key={s.label} className="inline-flex items-center gap-3.5">
                          {i > 0 && <span className={`${ML} text-mute`}>·</span>}
                          <a
                            href={s.href ?? "#"}
                            className="inline-flex items-center gap-2 border-b border-[rgba(255,79,46,.35)] pb-[3px] font-mono text-[10.5px] uppercase tracking-[.14em] text-verm transition-colors duration-300 hover:border-verm"
                          >
                            {s.label} ↗
                          </a>
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              {v.quote && (
                <div className="mt-10 flex gap-[22px] border-t border-hair pt-[34px]">
                  <span className="mt-2.5 shrink-0 font-serif text-[64px] leading-[.6] text-verm">”</span>
                  <div>
                    <div className={`${ML} mb-3 text-mute`}>Vad VD:n sa</div>
                    <p className="font-serif text-[20.5px] font-medium italic leading-[1.5]">{v.quote.text}</p>
                    <div className={`${ML} mt-3.5 text-mute`}>
                      — {v.quote.by}&nbsp;&nbsp;·&nbsp;&nbsp;{v.quote.role}&nbsp;&nbsp;·&nbsp;&nbsp;
                      <span className="text-verm">{v.quote.cite} ↗</span>
                    </div>
                  </div>
                </div>
              )}

              {(v.risks.length > 0 || v.opps.length > 0) && (
                <div className="mt-11 grid grid-cols-2 gap-11 border-t border-hair pt-[38px] max-[640px]:grid-cols-1">
                  <div>
                    <h3 className="mb-1 font-serif text-[25px] font-extrabold text-verm">Risker</h3>
                    <div className={`${ML} mb-[22px] text-mute`}>{v.risks.length} kritiska faktorer</div>
                    {v.risks.map((r, i) => (
                      <div key={r.h} className={`group flex gap-4 py-[13px] ${i > 0 ? "border-t border-hair" : ""}`}>
                        <span className="font-mono text-[19px] font-bold leading-[1.3] text-mute transition-colors group-hover:text-ivory">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <div className="mb-[3px] font-serif text-[16.5px] font-bold">{r.h}</div>
                          <p className="text-[12.8px] leading-[1.55] text-mute">{r.p}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div>
                    <h3 className="mb-1 font-serif text-[25px] font-extrabold text-sage">Möjligheter</h3>
                    <div className={`${ML} mb-[22px] text-mute`}>{v.opps.length} tillväxtvektorer</div>
                    {v.opps.map((o, i) => (
                      <div key={o.h} className={`group flex gap-4 py-[13px] ${i > 0 ? "border-t border-hair" : ""}`}>
                        <span className="font-mono text-[19px] font-bold leading-[1.3] text-mute transition-colors group-hover:text-ivory">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <div className="mb-[3px] font-serif text-[16.5px] font-bold">{o.h}</div>
                          <p className="text-[12.8px] leading-[1.55] text-mute">{o.p}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </article>
            )}
          </div>

          {/* Höger: kursgraf och nyckeltal ur rapporten (klistrad vid scroll) */}
          <aside className="flex min-w-0 flex-col gap-7 self-start min-[1101px]:sticky min-[1101px]:top-[88px]">
            <Suspense
              fallback={
                <p
                  role="status"
                  className="rounded-[14px] border border-hair bg-[rgba(242,234,219,.018)] px-[22px] py-24 text-center text-[13px] text-mute"
                >
                  Hämtar kurshistorik…
                </p>
              }
            >
              <CompanyChart ticker={v.ticker} name={v.name} />
            </Suspense>

            {v.metrics.length > 0 && (
              <div className="rounded-[14px] border border-hair bg-[rgba(242,234,219,.018)] p-[22px]">
                <div className="mb-4 flex items-center justify-between">
                  <span className={`${ML} text-mute`}>
                    Nyckeltal{v.metricsQuarter ? ` · ${v.metricsQuarter}` : ""}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[.16em] text-verm">
                    <span className="inline-block animate-spinSlow motion-reduce:animate-none">✦</span> Ur rapporten
                  </span>
                </div>
                {v.metrics.map((row, i) => (
                  <div
                    key={row.label}
                    className={`flex items-baseline justify-between gap-4 py-[13px] ${i > 0 ? "border-t border-hair" : ""}`}
                  >
                    <span className="text-[13.5px] text-ivory-2">{row.label}</span>
                    <span className="shrink-0 text-right">
                      <span className="font-mono text-[15.5px] font-bold text-ivory">
                        <MetricValue value={row.value} unit={row.unit} />
                      </span>
                      <span className="mt-[3px] block font-mono text-[9.5px] font-normal uppercase tracking-[.1em] text-verm">
                        s. {row.page}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>

      <Footer />
    </main>
  );
}
