// Dessa typer MÅSTE matcha Pydantic-modellerna i thesis-api/main.py.
// Ändrar du backend → uppdatera här i samma arbetspass.

export interface Company {
  id: string;
  ticker: string;
  name: string;
  sector: string | null;
  created_at: string;
}

/** Rad i GET /api/v1/companies. */
export type CompanyListItem = {
  id: string;
  ticker: string;
  name: string;
  sector: string | null;
  has_reports: boolean;
  latest_period: string | null; // t.ex. "Q3 2026", "Q4 2025/2026" eller "Helår 2025"
  latest_released_at: string | null; // t.ex. "2026-10-23"
};

export interface Source {
  page_number: number;
  similarity: number;
}

export interface AskResponse {
  answer: string;
  sources: Source[];
  truncated?: boolean; // svaret blev för långt och har kortats; saknas i äldre API-versioner
}

export interface ReportMetric {
  label: string;
  value: string; // exakt som i rapporten — ingen omräkning
  unit: string | null;
  page_number: number;
}

export interface MetricsResponse {
  quarter: string | null;
  metrics: ReportMetric[];
}
