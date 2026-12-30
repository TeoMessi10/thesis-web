import { createClient } from "@supabase/supabase-js";
import type { QuoteStore } from "./quote-service.ts";
import type { StockQuote } from "./stock-quote.ts";

const TABLE = "stock_quotes";
const TIMEOUT_MS = 4_000;

/**
 * Delad kurscache i Supabase — ENBART på servern. Tabellen har RLS utan policies,
 * så den kräver SUPABASE_SERVICE_ROLE_KEY. Utan nyckel returneras null. Finns inte
 * tabellen, eller svarar inte databasen, loggas felet och minnescachen används.
 */
export function createSupabaseQuoteStore(): QuoteStore | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const warn = (action: string, message: string) =>
    console.warn(`Kunde inte ${action} ${TABLE}, använder minnescachen: ${message}`);

  return {
    async load() {
      const { data, error } = await supabase
        .from(TABLE)
        .select("*")
        .not("price", "is", null)
        .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
      if (error) warn("läsa", error.message);
      return (data ?? []) as StockQuote[];
    },
    async save(quotes) {
      const { error } = await supabase
        .from(TABLE)
        .upsert(quotes, { onConflict: "ticker" })
        .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
      if (error) warn("spara till", error.message);
    },
  };
}
