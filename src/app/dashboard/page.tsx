import type { Metadata } from "next";
import AskBox from "@/components/AskBox";
import Footer from "@/components/Footer";
import { getCompanies } from "@/lib/api";
import { matchExactTicker } from "@/lib/companies";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Analys & AI — Thesis" };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ bolag?: string | string[]; q?: string | string[] }>;
}) {
  await requireUser();

  const [params, companies] = await Promise.all([searchParams, getCompanies()]);
  const ticker = matchExactTicker(first(params.bolag) ?? "");
  const question = first(params.q);

  return (
    <>
      <main className="mx-auto min-h-[calc(100vh-120px)] max-w-[1020px] px-8 pb-24 pt-[132px] max-[900px]:pt-[160px] max-[640px]:px-5">
        <h1 className="mb-3 font-serif text-[clamp(36px,5vw,56px)] font-extrabold leading-[1.06] tracking-[-.014em]">
          Vad vill du veta<span className="text-verm">?</span>
        </h1>
        <p className="mb-9 max-w-[720px] text-[15.5px] text-ivory-2">
          Svaren bygger enbart på bolagens egna rapporter, med sidhänvisning till varje påstående.
        </p>
        {/* Ny länk (t.ex. från Bolag-fliken) ska starta om arbetsytan med rätt förval. */}
        <AskBox
          key={`${ticker}|${question}`}
          companies={companies}
          initialTicker={ticker}
          initialQuestion={question}
        />
      </main>
      <Footer />
    </>
  );
}
