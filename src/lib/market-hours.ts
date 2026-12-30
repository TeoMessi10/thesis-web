/* Stockholmsbörsens öppettider och helgdagar. Rena funktioner utan beroenden.
   Halvdagar (stängning 13:00, t.ex. skärtorsdagen) behandlas som hela dagar: det
   kostar några extra hämtningar men ger aldrig fel kurs. */

const STOCKHOLM = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const DAY_MS = 24 * 60 * 60_000;
const OPEN_MINUTE = 9 * 60;
const CLOSE_MINUTE = 17 * 60 + 30;
/* Stängningsauktionen är klar 17:30 och källan släpar ca 15 min. */
const LOCK_MINUTE = 17 * 60 + 50;

/** Kortaste tid mellan två hämtningar under börstid. */
export const REFRESH_INTERVAL_MS = 15 * 60_000;

/** Datum (YYYY-MM-DD) och minut på dygnet i Stockholm. */
export function stockholmTime(at: Date): { date: string; minute: number } {
  const parts = Object.fromEntries(STOCKHOLM.formatToParts(at).map((p) => [p.type, p.value]));
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/* Kalenderdatum räknas i UTC så att sommartid aldrig flyttar en dag. */
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const addDays = (date: string, days: number) =>
  new Date(toUtc(date).getTime() + days * DAY_MS).toISOString().slice(0, 10);

/** Påskdagen enligt den gregorianska algoritmen (Meeus/Jones/Butcher). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Midsommarafton: fredagen 19–25 juni. */
function midsummerEve(year: number): string {
  const earliest = `${year}-06-19`;
  return addDays(earliest, (5 - toUtc(earliest).getUTCDay() + 7) % 7);
}

const FIXED_HOLIDAYS = new Set([
  "01-01", // nyårsdagen
  "01-06", // trettondedag jul
  "05-01", // första maj
  "06-06", // nationaldagen
  "12-24", // julafton
  "12-25", // juldagen
  "12-26", // annandag jul
  "12-31", // nyårsafton
]);

function isHoliday(date: string): boolean {
  if (FIXED_HOLIDAYS.has(date.slice(5))) return true;
  const year = Number(date.slice(0, 4));
  const easter = easterSunday(year);
  return [
    addDays(easter, -2), // långfredagen
    addDays(easter, 1), // annandag påsk
    addDays(easter, 39), // Kristi himmelsfärdsdag
    midsummerEve(year),
  ].includes(date);
}

/** Handlas det på Stockholmsbörsen det här datumet (YYYY-MM-DD)? */
export function isTradingDay(date: string): boolean {
  const weekday = toUtc(date).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !isHoliday(date);
}

export function isMarketOpen(now: Date = new Date()): boolean {
  const { date, minute } = stockholmTime(now);
  return isTradingDay(date) && minute >= OPEN_MINUTE && minute <= CLOSE_MINUTE;
}

/** Handelsdagen vars stängningskurser senast blev klara. */
function lastLockedDay(now: Date): string {
  const { date, minute } = stockholmTime(now);
  let day = minute >= LOCK_MINUTE ? date : addDays(date, -1);
  while (!isTradingDay(day)) day = addDays(day, -1);
  return day;
}

/**
 * Ska en kurs som hämtades `fetchedAt` hämtas om?
 * - Under börstid: när den är 15 minuter gammal.
 * - När börsen är stängd: bara om stängningskurserna från senaste handelsdagen
 *   saknas. Kvällar, helger och helgdagar blir det alltså inga fler anrop.
 */
export function needsRefresh(fetchedAt: Date | null, now: Date): boolean {
  if (!fetchedAt) return true;
  if (isMarketOpen(now)) return now.getTime() - fetchedAt.getTime() >= REFRESH_INTERVAL_MS;

  const lockedDay = lastLockedDay(now);
  const fetched = stockholmTime(fetchedAt);
  return fetched.date < lockedDay || (fetched.date === lockedDay && fetched.minute < LOCK_MINUTE);
}
