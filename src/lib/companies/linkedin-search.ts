/**
 * LinkedIn's own people search, filtered to 2nd-degree connections (people you
 * share a connection with) and the company name. Opens in the user's browser,
 * signed in as themselves; the app never reads LinkedIn.
 */
export const mutualsSearchUrl = (company: string) => peopleSearch(company, "S");

/** The same search, filtered to your own (1st-degree) connections. */
export const connectionsSearchUrl = (company: string) => peopleSearch(company, "F");

function peopleSearch(company: string, degree: "F" | "S"): string {
  const params = new URLSearchParams({ keywords: company.trim(), network: `["${degree}"]`, origin: "FACETED_SEARCH" });
  return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
}
