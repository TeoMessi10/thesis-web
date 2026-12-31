/* Kurshistorik till grafen på bolagssidan: perioder och typer.
   Fri från server-beroenden så att klientkomponenter kan importera härifrån. */

export const PERIODS = [
  { key: "1D", label: "1 dag" },
  { key: "1V", label: "1 vecka" },
  { key: "1M", label: "1 mån" },
  { key: "6M", label: "6 mån" },
  { key: "1Å", label: "1 år" },
  { key: "5Å", label: "5 år" },
] as const;

export type Period = (typeof PERIODS)[number]["key"];

export const DEFAULT_PERIOD: Period = "6M";

export const isPeriod = (value: string | null): value is Period => PERIODS.some((p) => p.key === value);

export interface PriceHistory {
  closes: number[]; // äldst först, minst två
  from: string; // första och sista kursens tidpunkt, ISO
  to: string;
}

/** Byt källa för grafen genom att implementera det här gränssnittet. */
export interface HistoryProvider {
  source: string;
  /** Kastar fel eller ger null när historik saknas. */
  fetchHistory(ticker: string, period: Period): Promise<PriceHistory | null>;
}

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", ...options });
const DATE = format({ day: "numeric", month: "short", year: "numeric" });
const TIME = format({ hour: "2-digit", minute: "2-digit" });

/** Tidsspannet som grafen visar, t.ex. "30 dec. 2026, 09:00–17:29" för en dag. */
export function fmtRange({ from, to }: PriceHistory): string {
  const [start, end] = [new Date(from), new Date(to)];
  const [startDay, endDay] = [DATE.format(start), DATE.format(end)];
  return startDay === endDay
    ? `${startDay}, ${TIME.format(start)}–${TIME.format(end)}`
    : `${startDay} – ${endDay}`;
}
