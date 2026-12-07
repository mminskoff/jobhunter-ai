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
  sort?: "score" | "newest" | "salary" | "company";
}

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
    sort: (one("sort") as JobFilters["sort"]) ?? "score",
  };
}

export function buildJobWhere(f: JobFilters): Prisma.JobWhereInput {
  const and: Prisma.JobWhereInput[] = [];
  if (!f.includeClosed) and.push({ listingStatus: { not: "closed" } });
  if (f.targetOnly) and.push({ OR: [{ roleFamily: { not: null } }, { isManual: true }] });
  if (f.q) and.push({ OR: [{ title: { contains: f.q } }, { companyName: { contains: f.q } }, { description: { contains: f.q } }] });
  if (f.company) and.push({ companyName: { contains: f.company } });
  if (f.family && f.family !== "any") and.push({ roleFamily: f.family });
  if (f.seniority?.length) and.push({ seniority: { in: f.seniority } });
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
  switch (f.sort) {
    case "newest":
      return [{ discoveredAt: "desc" }];
    case "salary":
      return [{ salaryMax: { sort: "desc", nulls: "last" } }, { matchRank: { sort: "desc", nulls: "last" } }];
    case "company":
      return [{ companyName: "asc" }, { matchScore: "desc" }];
    default:
      // Ties on the displayed score break on exact fit, then pay disclosed, then newest.
      return [{ matchScore: { sort: "desc", nulls: "last" } }, { matchRank: { sort: "desc", nulls: "last" } }, { salaryMax: { sort: "desc", nulls: "last" } }, { discoveredAt: "desc" }];
  }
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
