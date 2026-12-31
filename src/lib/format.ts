/* Rena formaterare (sv-SE) utan server-beroenden — säkra i klientkod. */

const sv = new Intl.NumberFormat("sv-SE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const fmtPrice = (v: number) => sv.format(v);
/** Signerat tal med riktigt minustecken (−), sv-SE-format. */
export const fmtSigned = (v: number) => `${v >= 0 ? "+" : "−"}${sv.format(Math.abs(v))}`;
export const fmtPct = (v: number) => `${fmtSigned(v)}%`;

/** T.ex. "30 december 2026 kl. 17:30", alltid svensk tid. */
export function fmtTimestamp(iso: string): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Stockholm",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")} kl. ${get("hour")}:${get("minute")}`;
}
