/* Which filters are on, in plain words, and the link that turns each one off. */
import type { JobFilters } from "./filter";
import { LEVEL_LABELS, type Seniority } from "../roles";

export type SearchParams = Record<string, string | string[] | undefined>;
export interface ActiveFilter { label: string; href: string }

export const REMOTE_LABELS: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "On-site", unknown: "Not stated" };
export const SOURCE_LABELS: Record<string, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", careers: "Career sites", manual: "Added by you" };

/** The Jobs page with some of the current filters changed. `null` removes one. Always goes back to page 1. */
export function jobsHref(sp: SearchParams, change: Record<string, string | null> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const s = Array.isArray(v) ? v.join(",") : v;
    if (s && k !== "page") p.set(k, s);
  }
  for (const [k, v] of Object.entries(change)) if (v === null) p.delete(k); else p.set(k, v);
  const q = p.toString();
  return q ? `/jobs?${q}` : "/jobs";
}

const day = (s: string) => {
  const d = new Date(s);
  // A plain date ("2026-12-01") is read as UTC, so it has to be shown in UTC too.
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", ...(s.length === 10 ? { timeZone: "UTC" } : {}) });
};
const levelName = (l: string) => LEVEL_LABELS[l as Seniority] ?? l;

export function activeFilters(sp: SearchParams, f: JobFilters, opts: { myLevels?: string[]; roleName: (id: string) => string }): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  const add = (label: string, ...keys: string[]) => out.push({ label, href: jobsHref(sp, Object.fromEntries(keys.map((k) => [k, null]))) });
  const mine = opts.myLevels ?? [];
  if (f.q) add(`“${f.q}”`, "q");
  if (f.family && f.family !== "any") add(opts.roleName(f.family), "family");
  if (f.seniority?.includes("any")) { if (mine.length) add("Any level", "seniority"); }
  else if (f.seniority) {
    for (const l of f.seniority) {
      const rest = f.seniority.filter((x) => x !== l);
      out.push({ label: l === "unknown" ? "Level not in the title" : levelName(l), href: jobsHref(sp, { seniority: rest.length ? rest.join(",") : mine.length ? "any" : null }) });
    }
  } else if (mine.length && !f.status) out.push({ label: `Your levels: ${mine.map(levelName).join(", ")}`, href: jobsHref(sp, { seniority: "any" }) });
  if (f.remote) add(f.remote === "unknown" ? "Remote or on-site not stated" : REMOTE_LABELS[f.remote] ?? f.remote, "remote");
  if (f.minScore) add(f.minScore === 75 ? "Strong matches" : `Match ${f.minScore} or higher`, "minScore");
  if (f.company) add(`Company: ${f.company}`, "company");
  if (f.location) add(`Place: ${f.location}`, "location");
  if (f.minSalary) add(`Pays $${f.minSalary.toLocaleString("en-US")} or more`, "minSalary");
  if (f.hideUnknownSalary) add("Pay listed", "hideUnknownSalary");
  if (f.since) add(`Found since ${day(f.since)}`, "since");
  if (f.status) add(f.status === "Discovered" ? "Not started" : f.status, "status");
  if (f.ats) add(`From: ${SOURCE_LABELS[f.ats] ?? f.ats}`, "ats");
  if (f.funding) add(f.funding === "recent" ? "Recently funded" : "Funded startups", "funding");
  if (f.known) add("You know someone", "known");
  if (!f.targetOnly) add("Other job titles too", "targetOnly");
  if (f.anyLocation) add("Outside your places too", "anyLocation");
  if (f.includeClosed) add("Closed jobs too", "includeClosed");
  if (f.repeats) add("Every post of a job", "repeats");
  return out;
}
