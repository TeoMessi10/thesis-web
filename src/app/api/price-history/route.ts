import { NextResponse } from "next/server";
import { findCompanyByTicker } from "@/lib/company-lookup";
import { getCompanyHistory } from "@/lib/market";
import { isPeriod } from "@/lib/price-history";
import { getCurrentUser } from "@/lib/supabase/server";

/* Kurshistorik till periodknapparna på bolagssidan. Kräver inloggning precis som
   sidan, och bara kända bolag släpps vidare till Yahoo. */
export async function GET(request: Request) {
  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: "Inloggning krävs" }, { status: 401 });
  }
  const params = new URL(request.url).searchParams;
  const period = params.get("period");
  if (!isPeriod(period)) return NextResponse.json({ error: "Okänd period" }, { status: 400 });

  const company = await findCompanyByTicker(params.get("ticker") ?? "").catch(() => null);
  if (!company) return NextResponse.json({ error: "Okänt bolag" }, { status: 404 });

  const history = await getCompanyHistory(company.ticker, period);
  return NextResponse.json({ history }, { headers: { "Cache-Control": "no-store" } });
}
