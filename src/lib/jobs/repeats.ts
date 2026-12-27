/* The same job is often posted once for each city. Lists show it once; Overview and Jobs both use this, so their numbers match. */

export interface Listing {
  title: string;
  companyName: string;
  application?: { status: string; appliedAt?: Date | null; flagged?: boolean; notes?: string } | null;
}

/** Same company and same title. Capitals and extra spaces don't count. */
export const repeatKey = (j: Listing) => [j.companyName, j.title].map((s) => s.trim().replace(/\s+/g, " ").toLowerCase()).join("|");

/** They've done something with this one. A bare "Discovered" record is made just by saving a job, so it doesn't count. */
export function isTracked(j: Listing): boolean {
  const a = j.application;
  return Boolean(a && (a.status !== "Discovered" || a.appliedAt || a.flagged || a.notes?.trim()));
}

export interface Grouped<T> { job: T; repeats: T[] }

/** One entry for each job, in the order given, with the hidden posts attached. The first post is kept,
    unless they're already tracking one: every tracked post stays, and only the untracked ones hide behind it. */
export function groupRepeats<T extends Listing>(jobs: T[]): Grouped<T>[] {
  const groups = new Map<string, T[]>();
  for (const j of jobs) groups.set(repeatKey(j), [...(groups.get(repeatKey(j)) ?? []), j]);
  const kept = new Map<T, T[]>();
  for (const posts of groups.values()) {
    const tracked = posts.filter(isTracked);
    const show = tracked.length ? tracked : posts.slice(0, 1);
    show.forEach((j, i) => kept.set(j, i ? [] : posts.filter((p) => !show.includes(p))));
  }
  return jobs.filter((j) => kept.has(j)).map((job) => ({ job, repeats: kept.get(job)! }));
}

export const hideRepeats = <T extends Listing>(jobs: T[]): T[] => groupRepeats(jobs).map((g) => g.job);

/** What to say about the posts that are hidden, or null when there are none. */
export function repeatNote(job: { location?: string | null }, repeats: { location?: string | null }[]): string | null {
  if (!repeats.length) return null;
  const places = [...new Set(repeats.map((r) => r.location).filter((l): l is string => Boolean(l) && l !== job.location))];
  if (!places.length) return `Posted ${repeats.length + 1} times`;
  return places.length === 1 ? `Also in ${places[0]}` : `Also in ${places.length} more places`;
}
