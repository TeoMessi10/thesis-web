import { companyList } from "./companies";
import { Company, CompanyListItem, AskResponse, MetricsResponse } from "./types";

/* Backend-origin. Sätts via NEXT_PUBLIC_API_BASE_URL i produktion (Railway-URL,
   t.ex. https://thesis-api.up.railway.app) och faller tillbaka på lokal backend
   under utveckling. Måste vara NEXT_PUBLIC_ eftersom askCompany anropas från
   klienten. API:t versioneras i sökvägen (/api/v1) — den läggs på här. */
const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") ?? "http://127.0.0.1:8000";
const API_BASE = `${process.env.NEXT_PUBLIC_API_BASE ?? "http://127.0.0.1:8000"}/api/v1`;

/** Hämtar ett bolag baserat på ticker. Kastar fel om bolaget inte finns.
   Namn/sektor ändras nästan aldrig — cachas 1 h så dashboard/bolagssidor
   inte väntar på backend (Railway kan dessutom kallstarta). */
export async function getCompany(ticker: string): Promise<Company> {
  const res = await fetch(`${API_BASE}/companies/${ticker}`, {
    next: { revalidate: 3600 },
  });
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(`Bolaget "${ticker}" hittades inte`);
    }
    throw new Error(`Fel vid hämtning (${res.status})`);
  }
  return res.json();
}

/** Alla OMXS30-bolag, med uppgift om vilka som har en indexerad rapport.
   Anropas server-side; cachas 5 min. Svarar inte backend, eller saknar den
   endpointen, används den lokala katalogen i stället. */
export async function getCompanies(): Promise<CompanyListItem[]> {
  try {
    const res = await fetch(`${API_BASE}/companies`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const companies: CompanyListItem[] = await res.json();
    return companyList(companies);
  } catch (e) {
    console.warn("Kunde inte hämta bolagslistan, använder lokal katalog:", e instanceof Error ? e.message : e);
    return companyList(null);
  }
}

/** Nyckeltal extraherade ur senaste rapporten, med sidhänvisning.
   Anropas server-side; cachas 1 h (extraktionen kostar ett Claude-anrop). */
export async function getMetrics(ticker: string): Promise<MetricsResponse> {
  const res = await fetch(`${API_BASE}/companies/${ticker}/metrics`, {
    next: { revalidate: 3600 },
  });
  if (!res.ok) {
    throw new Error(`Fel vid hämtning av nyckeltal (${res.status})`);
  }
  return res.json();
}

/** Ställer en fråga om ett bolag och får ett källtroget svar. */
export async function askCompany(
  ticker: string,
  question: string
): Promise<AskResponse> {
  const res = await fetch(`${API_BASE}/companies/${ticker}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  if (!res.ok) {
    throw new Error(`Fel vid fråga (${res.status})`);
  }
  return res.json();
}
