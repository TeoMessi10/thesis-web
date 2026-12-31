import { cache } from "react";
import { getCompanies, getCompany } from "./api";
import type { CompanyListItem } from "./types";

/* Sparar ett backend-anrop för adresser som omöjligt kan vara en ticker. */
const TICKER = /^[A-Z0-9-]{1,15}$/;

/**
 * Bolaget för en ticker i URL:en, oavsett skiftläge. Null när det inte finns.
 * Kastar fel när backend inte svarar och bolaget saknas i den lokala katalogen.
 * `cache` gör att sidan och dess titel delar på samma uppslag.
 */
export const findCompanyByTicker = cache(async (raw: string): Promise<CompanyListItem | null> => {
  const ticker = raw.toUpperCase();
  if (!TICKER.test(ticker)) return null;

  const listed = (await getCompanies()).find((c) => c.ticker.toUpperCase() === ticker);
  if (listed) return listed;

  /* Listan kan vara den lokala katalogen, som bara har OMXS30. */
  const company = await getCompany(ticker);
  return company && { ...company, has_reports: true, latest_period: null, latest_released_at: null };
});
