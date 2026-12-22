/* Distance between where someone wants to work and a posting's location text. Uses ZIP data on this
   computer, so nobody's address is sent anywhere. */
import zipcodes, { type ZipPlace } from "zipcodes";

const RAD = Math.PI / 180;
function miles(a: ZipPlace, b: ZipPlace): number {
  const dLat = (b.latitude - a.latitude) * RAD;
  const dLon = (b.longitude - a.longitude) * RAD;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * RAD) * Math.cos(b.latitude * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const cityCache = new Map<string, ZipPlace[]>();
function cityZips(city: string, state: string): ZipPlace[] {
  const c = city.trim().replace(/\s+city$/i, (m) => (/^new york city$/i.test(city.trim()) ? "" : m));
  const key = `${c}|${state}`.toLowerCase();
  let v = cityCache.get(key);
  if (!v) {
    v = c && state ? zipcodes.lookupByName(c, state).filter((z) => z.country === "US") : [];
    cityCache.set(key, v);
  }
  return v;
}

/** "07936", "Newark, NJ" or "Newark, NJ 07102" → a point on the map, or null. */
export function placeOf(near: string): ZipPlace | null {
  const zip = near.match(/\b\d{5}\b/)?.[0];
  if (zip) return zipcodes.lookup(zip) ?? null;
  const [city, state] = near.split(",").map((x) => x.trim());
  return city && state ? (cityZips(city, state)[0] ?? null) : null;
}

/** Miles from `near` to the closest city named in a posting's location; null when either can't be placed. */
export function milesAway(near: string, location: string): number | null {
  const from = placeOf(near);
  if (!from) return null;
  let best: number | null = null;
  const add = (zips: ZipPlace[]) => {
    for (const z of zips) {
      const m = miles(from, z);
      if (best === null || m < best) best = m;
    }
  };
  // Often listed without a state, e.g. "San Francisco, NYC".
  if (/\b(nyc|new york city|manhattan|brooklyn)\b/i.test(location)) add(cityZips("New York", "NY"));
  for (const seg of location.split(/[;|•/()]|\s+(?:or|and|-|–)\s+/i)) {
    const parts = seg.split(",").map((x) => x.replace(/\b\d{5}(-\d{4})?\b/, "").trim()).filter(Boolean);
    if (/^new york$/i.test(parts[0] ?? "")) add(cityZips("New York", "NY"));
    // "City, State" and the reverse ("US, NJ, Newark").
    for (let i = 0; i + 1 < parts.length; i++) {
      add(cityZips(parts[i], parts[i + 1]));
      add(cityZips(parts[i + 1], parts[i]));
    }
    // A city on its own counts when there's one by that name in your state.
    if (parts.length === 1) add(cityZips(parts[0], from.state));
  }
  return best === null ? null : Math.round(best);
}
