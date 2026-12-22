/* City and ZIP suggestions for the location field, from the ZIP data already in the app (nothing is sent out). */
import zipcodes from "zipcodes";

interface City { label: string; city: string; key: string; state: string; zips: number }

const MILITARY = new Set(["AA", "AE", "AP"]);
const NICKNAMES: Record<string, string> = { nyc: "new york", la: "los angeles", sf: "san francisco", dc: "washington, dc", philly: "philadelphia", vegas: "las vegas" };

/** "St. Louis", "Saint Louis" and "st louis" all compare the same. */
const plain = (s: string) => s.toLowerCase().replace(/[.'’]/g, "").replace(/\b(st|saint)\b/g, "saint").replace(/\b(ft|fort)\b/g, "fort").replace(/\s+/g, " ").trim();

let cache: City[] | null = null;
/** Every US city once, biggest first. The number of ZIP codes stands in for size. */
function cities(): City[] {
  if (cache) return cache;
  const all = new Map<string, City>();
  for (const z of Object.values(zipcodes.codes)) {
    if (z.country !== "US" || MILITARY.has(z.state)) continue;
    const label = `${z.city}, ${z.state}`;
    const seen = all.get(label);
    if (seen) seen.zips++;
    else all.set(label, { label, city: z.city, key: plain(z.city), state: z.state, zips: 1 });
  }
  cache = [...all.values()].sort((a, b) => b.zips - a.zips || a.label.localeCompare(b.label));
  return cache;
}

export function suggestPlaces(query: string, max = 6): string[] {
  let q = query.trim().slice(0, 60);
  if (/^\d{3,5}$/.test(q)) {
    const out: string[] = [];
    for (const [zip, z] of Object.entries(zipcodes.codes)) {
      if (zip.startsWith(q) && z.country === "US" && !MILITARY.has(z.state)) out.push(`${z.city}, ${z.state} ${zip}`);
      if (out.length >= max) break;
    }
    return out;
  }
  q = NICKNAMES[q.toLowerCase()] ?? q;
  const [rawCity, rawState = ""] = q.split(",");
  const city = plain(rawCity);
  if (city.length < 2) return [];
  const typed = rawState.trim();
  const full = typed.length > 2 ? zipcodes.states.normalize(typed.toUpperCase()) : "";
  const state = (full || typed).toUpperCase();
  const inState = (c: City) => !state || c.state.startsWith(state);
  const starts = cities().filter((c) => c.key.startsWith(city) && inState(c));
  // "New York" typed in full should beat longer names that start the same way.
  starts.sort((a, b) => Number(b.key === city && b.zips > 3) - Number(a.key === city && a.zips > 3));
  return starts.slice(0, max).map((c) => c.label);
}
