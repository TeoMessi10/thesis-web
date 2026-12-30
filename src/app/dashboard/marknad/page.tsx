import type { Metadata } from "next";
import { Suspense } from "react";
import Footer from "@/components/Footer";
import MarketTable from "@/components/MarketTable";
import { getCompanies } from "@/lib/api";
import { findCompany } from "@/lib/companies";
import { getOmxs30Snapshot } from "@/lib/market";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Marknad — Thesis" };

async function MarketSection() {
  const [companies, snapshot] = await Promise.all([getCompanies(), getOmxs30Snapshot()]);
  /* API:t kan lista bolag utanför OMXS30 — de hör inte hemma i den här tabellen. */
  return <MarketTable companies={companies.filter((c) => findCompany(c.ticker))} initial={snapshot} />;
}

export default async function MarketPage() {
  await requireUser();

  return (
    <>
      <main className="mx-auto min-h-[calc(100vh-120px)] max-w-wrap px-12 pb-24 pt-[132px] max-[1100px]:px-8 max-[900px]:pt-[160px] max-[640px]:px-5">
        <h1 className="mb-3 font-serif text-[clamp(36px,5vw,56px)] font-extrabold leading-[1.06] tracking-[-.014em]">
          Marknad
        </h1>
        <p className="mb-9 max-w-[640px] text-[15.5px] text-ivory-2">
          Alla aktier i OMXS30 med kurs och utveckling. Förändringen är ren kursutveckling, utan utdelningar.
        </p>
        <Suspense
          fallback={
            <p
              role="status"
              className="rounded-[18px] border border-hair bg-[rgba(242,234,219,.018)] px-7 py-16 text-center text-[14px] text-mute"
            >
              Hämtar kurser…
            </p>
          }
        >
          <MarketSection />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}
