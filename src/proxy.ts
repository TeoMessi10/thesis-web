import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Kör session-refresh på alla sidor som läser sessionen på servern: startsidan
     * och /login (skickar inloggade vidare), /dashboard och /[ticker]. Server
     * Components kan inte spara en förnyad token, så utan proxyn här skulle en
     * utgången session förbrukas och användaren loggas ut. Utan sessionscookie
     * görs inget nätverksanrop, så utloggade besökare påverkas inte.
     * Undantas: /signup, /api, _next/static, _next/image, favicon.ico, bildfiler.
     */
    "/((?!api|signup|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
