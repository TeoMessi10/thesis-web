import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Kör session-refresh BARA där den behövs — varje träff kostar en
     * nätverksrundresa till Supabase. Undantas:
     * - startsidan (|$), /login, /signup, /api — publika, läser ingen session
     *   på servern (NavAuth kollar inloggning client-side)
     * - _next/static, _next/image, favicon.ico och bildfiler
     * Kvar blir skyddade sidor: /dashboard och /[ticker].
     */
    "/((?!api|login|signup|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$|$).*)",
  ],
};
