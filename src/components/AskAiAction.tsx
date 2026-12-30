import Link from "next/link";
import type { CompanyListItem } from "@/lib/types";

/** Länk till AI-arbetsytan, eller en notis när bolaget saknar indexerad rapport. */
export default function AskAiAction({ company }: { company: CompanyListItem }) {
  if (!company.has_reports) {
    return (
      <span className="inline-block whitespace-nowrap rounded-full border border-hair px-4 py-2 font-mono text-[11px] text-mute">
        Rapport kommer snart
      </span>
    );
  }
  return (
    <Link
      href={`/dashboard?bolag=${company.ticker}`}
      aria-label={`Fråga AI:n om ${company.name}`}
      className="inline-block whitespace-nowrap rounded-full border border-[rgba(255,79,46,.4)] bg-[rgba(255,79,46,.06)] px-4 py-2 font-mono text-[11px] text-verm transition-colors duration-300 hover:border-verm hover:bg-[rgba(255,79,46,.12)]"
    >
      Fråga AI:n →
    </Link>
  );
}
