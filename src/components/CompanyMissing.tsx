import Link from "next/link";
import Footer from "@/components/Footer";

/** Helsida när bolaget i URL:en inte finns eller inte kunde hämtas. */
export default function CompanyMissing({ title }: { title: string }) {
  return (
    <main className="pt-[68px] max-[900px]:pt-[116px]">
      <div className="mx-auto max-w-wrap px-12 pb-[140px] pt-[120px] max-[1100px]:px-8 max-[640px]:px-5">
        <div className="mb-5 font-mono text-[11px] font-medium uppercase tracking-[.2em] text-verm">Bolag saknas</div>
        <h1 className="max-w-[680px] font-serif text-[clamp(34px,4.6vw,54px)] font-extrabold leading-[1.06] tracking-[-.014em]">
          {title}
        </h1>
        <p className="mt-5 max-w-[480px] text-[15px] text-ivory-2">
          Kontrollera tickern eller se alla{" "}
          <Link href="/dashboard/bolag" className="text-ivory underline underline-offset-4 hover:text-verm">
            tillgängliga bolag
          </Link>
          .
        </p>
        <Link
          href="/dashboard"
          className="mt-9 inline-flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[.18em] text-verm"
        >
          ← Tillbaka till Analys &amp; AI
        </Link>
      </div>
      <Footer />
    </main>
  );
}
