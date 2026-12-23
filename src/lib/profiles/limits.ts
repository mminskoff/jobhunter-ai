/* Things a job can ask for that someone can't or won't do. Read from the posting's own words, so it only
   counts what's clearly stated. */
export const LIMITS = [
  { id: "degree", label: "College degree", says: "asks for a college degree", test: /\b(bachelor'?s?|master'?s) (degree )?(is )?(required|in\b|degree)|\bdegree (is )?required|\b(ba|bs|b\.a\.|b\.s\.)\/?(bs|b\.s\.)? (degree )?(required|in\b)|\bcollege degree\b/ },
  { id: "clearance", label: "Security clearance", says: "asks for a security clearance", test: /\b(security|secret|ts\/sci|top secret|government) clearance\b|\bts\/sci\b/ },
  { id: "travel", label: "Regular travel", says: "includes regular travel", test: /\btravel (is )?required|\brequires? (\w+ ){0,3}travel\b|\b([2-9]\d|100)\s?% (\w+ ){0,2}travel|\btravel (\w+ ){0,4}([2-9]\d|100)\s?%/ },
  { id: "nights", label: "Nights or weekends", says: "includes nights or weekends", test: /\b(nights?|evenings?|weekends?|overnight|graveyard) (and|or|\/) (nights?|evenings?|weekends?|holidays?)\b|\b(night|overnight|graveyard|third|3rd|weekend) shifts?\b|\b(work|available|availability) (\w+ ){0,3}weekends\b/ },
  { id: "lifting", label: "Heavy lifting", says: "includes heavy lifting", test: /\blift(ing)? (\w+ ){0,5}([4-9]\d|1\d\d)\+? ?(lbs?|pounds)\b|\bheavy lifting\b/ },
  { id: "license", label: "Driver's license", says: "asks for a driver's license", test: /\bdriver['’]?s['’]? licen[sc]e\b|\bdriving licen[sc]e\b/ },
  { id: "sponsorship", label: "No visa sponsorship", says: "doesn't sponsor visas", test: /\b(not|unable to|cannot|can't|won't|no)\b[^.\n]{0,40}\bsponsor(ship)?\b|\bwithout (\w+ ){0,4}sponsorship\b|\bsponsorship is not\b/ },
] as const;
export type LimitId = (typeof LIMITS)[number]["id"];
export const isLimit = (x: string): x is LimitId => LIMITS.some((l) => l.id === x);

/** The person's limits this posting runs into. "Degree or equivalent experience" isn't one. */
export function limitsHit(text: string, limits: string[] | undefined): (typeof LIMITS)[number][] {
  const t = text.toLowerCase();
  return LIMITS.filter((l) => limits?.includes(l.id) && l.test.test(t) && !(l.id === "degree" && /\b(or|and\/or) (\w+ ){0,3}(equivalent|experience)\b|\bin lieu of\b|\bdegree (is )?(preferred|a plus|not required)\b|\bno degree\b/.test(t)));
}
