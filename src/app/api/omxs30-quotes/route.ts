import { NextResponse } from "next/server";
import { getOmxs30Snapshot } from "@/lib/market";
import { getCurrentUser } from "@/lib/supabase/server";

/* Kurserna till Marknad-tabellen. Kräver inloggning precis som sidan. Hur ofta
   Yahoo faktiskt anropas styrs av servercachen, inte av den här routen. */
export async function GET() {
  if (!(await getCurrentUser())) {
    return NextResponse.json({ error: "Inloggning krävs" }, { status: 401 });
  }
  return NextResponse.json(await getOmxs30Snapshot(), { headers: { "Cache-Control": "no-store" } });
}
