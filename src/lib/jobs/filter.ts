/* Search/filter logic for the Jobs view (pure → Prisma where clause; unit-tested). */
import type { Prisma } from "@prisma/client";

export interface JobFilters {
  q?: string; // title/company/description keyword
  company?: string;
  family?: string; // role family id or "any"
  seniority?: string[]; // levels
  location?: string; // free text
  remote?: string; // remote | hybrid | onsite | unknown
  minSalary?: number; // annual max-salary floor (jobs with unknown salary are kept unless hideUnknownSalary)
  hideUnknownSalary?: boolean;
  minScore?: number;
  since?: string; // ISO date
  status?: string; // application status; "Discovered" includes untracked jobs
  ats?: string;
  includeClosed?: boolean;
  targetOnly?: boolean;
  anyLocation?: boolean; // include jobs scored as outside your locations (hidden by default)
  funding?: "recent" | "any"; // company postings mention a recent round / any venture funding
  known?: boolean; // you have a LinkedIn connection at the company
  repeats?: boolean; // show every post of a job, not just one (see repeats.ts)
  sort?: SortKey;
  dir?: "asc" | "desc"; // omitted = the column's natural direction (see SORT_DEFAULT_DIR)
}

export const SORT_KEYS = ["score", "title", "company", "salary", "status", "newest"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
/** Natural first-click direction per column: best/highest/newest/furthest-along first, names A→Z. */
export const SORT_DEFAULT_DIR: Record<SortKey, "asc" | "desc"> = { score: "desc", title: "asc", company: "asc", salary: "desc", status: "desc", newest: "desc" };

const LIST_KEYS = ["seniority"];

export function parseFilters(sp: Record<string, string | string[] | undefined>): JobFilters {
  const one = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const num = (k: string) => {
    const v = one(k);
    return v && !isNaN(Number(v)) ? Number(v) : undefined;
  };
  const list = (k: string) => {
    const v = sp[k];
    const arr = (Array.isArray(v) ? v : v ? v.split(",") : []).map((s) => s.trim()).filter(Boolean);
    return arr.length ? arr : undefined;
  };
  void LIST_KEYS;
  return {
    q: one("q"),
    company: one("company"),
    family: one("family"),
    seniority: list("seniority"),
    location: one("location"),
    remote: one("remote"),
    minSalary: num("minSalary"),
    hideUnknownSalary: one("hideUnknownSalary") === "1",
    minScore: num("minScore"),
    since: one("since"),
    status: one("status"),
    ats: one("ats"),
    includeClosed: one("includeClosed") === "1",
    targetOnly: one("targetOnly") !== "0",
    anyLocation: one("anyLocation") === "1",
    funding: one("funding") === "recent" || one("funding") === "any" ? (one("funding") as "recent" | "any") : undefined,
    known: one("known") === "1",
    repeats: one("repeats") === "1",
    sort: SORT_KEYS.includes(one("sort") as SortKey) ? (one("sort") as SortKey) : "score",
    dir: one("dir") === "asc" || one("dir") === "desc" ? (one("dir") as "asc" | "desc") : undefined,
  };
}

/** Adds the levels picked in "What you're looking for", unless the filters already say which (or "any").
    Titles that don't state a level still show. Jobs you're tracking show whatever their level. */
export function withMyLevels(f: JobFilters, levels: string[] | undefined): JobFilters {
  return f.seniority || f.status || !levels?.length ? f : { ...f, seniority: [...levels, "unknown"] };
}

/** Company lists the funding and connection filters need (looked up by the page, so this stays pure). */
export interface CompanyLists {
  recentlyFunded?: string[];
  funded?: string[];
  known?: string[];
}

export function buildJobWhere(f: JobFilters, lists: CompanyLists = {}): Prisma.JobWhereInput {
  const and: Prisma.JobWhereInput[] = [];
  if (f.funding) and.push({ companyName: { in: (f.funding === "recent" ? lists.recentlyFunded : lists.funded) ?? [] } });
  if (f.known) and.push({ companyName: { in: lists.known ?? [] } });
  if (!f.includeClosed) and.push({ listingStatus: { not: "closed" } });
  if (f.targetOnly) and.push({ OR: [{ roleFamily: { not: null } }, { isManual: true }] });
  // The flag is written by scoring (MatchResult.outsideLocations); unscored jobs stay visible.
  if (!f.anyLocation) and.push({ OR: [{ matchJson: null }, { NOT: { matchJson: { contains: '"outsideLocations":true' } } }] });
  if (f.q) and.push({ OR: [{ title: { contains: f.q } }, { companyName: { contains: f.q } }, { description: { contains: f.q } }] });
  if (f.company) and.push({ companyName: { contains: f.company } });
  if (f.family && f.family !== "any") and.push({ roleFamily: f.family });
  if (f.seniority?.length && !f.seniority.includes("any")) {
    const at = { seniority: { in: f.seniority } };
    and.push(f.seniority.includes("unknown") ? { OR: [at, { seniority: null }] } : at);
  }
  if (f.location) {
    const terms = f.location.split(/[,|]/).map((t) => t.trim()).filter(Boolean);
    and.push({ OR: terms.map((t) => ({ location: { contains: t } })) });
  }
  if (f.remote) and.push({ remoteType: f.remote });
  if (f.minSalary) {
    and.push(
      f.hideUnknownSalary
        ? { salaryMax: { gte: f.minSalary } }
        : { OR: [{ salaryMax: { gte: f.minSalary } }, { salaryMax: null }] },
    );
  } else if (f.hideUnknownSalary) and.push({ salaryMax: { not: null } });
  if (f.minScore) and.push({ matchScore: { gte: f.minScore } });
  if (f.since) {
    const d = new Date(f.since);
    if (!isNaN(d.getTime())) and.push({ discoveredAt: { gte: d } });
  }
  if (f.ats) and.push({ atsProvider: f.ats });
  if (f.status) {
    and.push(f.status === "Discovered" ? { OR: [{ application: null }, { application: { status: "Discovered" } }] } : { application: { status: f.status } });
  }
  return and.length ? { AND: and } : {};
}

export function buildJobOrder(f: JobFilters): Prisma.JobOrderByWithRelationInput[] {
  const sort = f.sort ?? "score";
  const d = f.dir ?? SORT_DEFAULT_DIR[sort];
  const best: Prisma.JobOrderByWithRelationInput[] = [{ matchScore: { sort: "desc", nulls: "last" } }, { matchRank: { sort: "desc", nulls: "last" } }];
  switch (sort) {
    case "newest":
      return [{ discoveredAt: d }, ...best];
    case "salary":
      return [{ salaryMax: { sort: d, nulls: "last" } }, ...best];
    case "company":
      return [{ companyName: d }, ...best];
    case "title":
      return [{ title: d }, ...best];
    case "status": // pipeline order is applied in memory by sortByStatus; fetch best-first so ties stay best-first
    default:
      // Ties on the displayed score break on exact fit, then pay disclosed, then newest.
      return [{ matchScore: { sort: sort === "score" ? d : "desc", nulls: "last" } }, { matchRank: { sort: sort === "score" ? d : "desc", nulls: "last" } }, { salaryMax: { sort: "desc", nulls: "last" } }, { discoveredAt: "desc" }];
  }
}

/** Pipeline order (Discovered → … → Offer, then Rejected/Withdrawn), stable so equal statuses keep match order. */
export function sortByStatus<T extends { application?: { status: string } | null }>(jobs: T[], order: readonly string[], dir: "asc" | "desc"): T[] {
  const rank = (j: T) => order.indexOf(j.application?.status ?? "Discovered");
  return jobs.map((j, i) => ({ j, i })).sort((a, b) => (dir === "desc" ? rank(b.j) - rank(a.j) : rank(a.j) - rank(b.j)) || a.i - b.i).map((x) => x.j);
}

export function filtersToQuery(f: Partial<JobFilters>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (v === undefined || v === "" || v === false) continue;
    if (Array.isArray(v)) {
      if (v.length) p.set(k, v.join(","));
    } else p.set(k, v === true ? "1" : String(v));
  }
  return p.toString();
}
