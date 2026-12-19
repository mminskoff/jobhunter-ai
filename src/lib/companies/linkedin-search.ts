/**
 * LinkedIn's own people search, filtered to 2nd-degree connections (people you
 * share a connection with) and the company name. Opens in the user's browser,
 * signed in as themselves; the app never reads LinkedIn.
 */
export function mutualsSearchUrl(company: string): string {
  const params = new URLSearchParams({ keywords: company.trim(), network: '["S"]', origin: "FACETED_SEARCH" });
  return `https://www.linkedin.com/search/results/people/?${params.toString()}`;
}
