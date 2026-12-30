import type { ReportMetric } from "./types";

/* Backend låter modellen namnge nyckeltalen, så samma mått kan heta olika för
   olika bolag. Kolumnerna följer de fem mått som extraktionen prioriterar.
   Närliggande men olika mått (EBITDA, tillväxt) hamnar i `rest` hellre än i
   fel kolumn. */
export const METRIC_COLUMNS: { label: string; match: RegExp; exclude?: RegExp }[] = [
  {
    label: "Nettoomsättning",
    match: /omsättning|intäkter|försäljning/i,
    exclude: /tillväxt|förändring|ökning|organisk|andel|marginal|per aktie|kostnad/i,
  },
  {
    label: "Rörelseresultat",
    match: /rörelseresultat|\bebita?\b/i,
    exclude: /marginal|tillväxt|förändring|ökning/i,
  },
  { label: "Rörelsemarginal", match: /rörelsemarginal|\bebita?[- ]?marginal/i, exclude: /förändring/i },
  { label: "Vinst per aktie", match: /(vinst|resultat) per aktie|\beps\b/i, exclude: /tillväxt|förändring/i },
  { label: "Kassaflöde", match: /kassaflöde/i, exclude: /förändring|per aktie/i },
];

/** `columns` har en plats per METRIC_COLUMNS (null om måttet saknas), `rest` är övriga. */
export function groupMetrics(metrics: ReportMetric[]): {
  columns: (ReportMetric | null)[];
  rest: ReportMetric[];
} {
  const columns = METRIC_COLUMNS.map(({ label, match, exclude }) => {
    const hits = metrics.filter((m) => match.test(m.label) && !exclude?.test(m.label));
    return hits.find((m) => m.label.toLowerCase() === label.toLowerCase()) ?? hits[0] ?? null;
  });
  return { columns, rest: metrics.filter((m) => !columns.includes(m)) };
}
