/* Job Scout — company career sites that aren't on Greenhouse/Lever/Ashby:
   Workday (Adobe, Salesforce, NVIDIA, …), Eightfold (Netflix, American Express) and Apple.
   Each uses the site's own public job search (the same data its pages load), checks robots.txt first,
   paces requests per host, and only keeps design-related titles. Nothing here signs in or bypasses a block. */
import { parse } from "node-html-parser";
import { isDesignRelated } from "../roles";
import { detectRemote, extractSections, htmlToText, parseSalary } from "../text";
import type { FeedOutcome, NormalizedJob } from "../types";
import { politeFetch } from "./connectors";
import { robotsAllows } from "./manual";

/* eslint-disable @typescript-eslint/no-explicit-any */

const SEARCH = "designer";

/** What to search for and which titles to keep (defaults: design roles). */
export interface SiteSearch {
  search?: string;
  keep?: (title: string) => boolean;
  /** Jobs already saved with details; their detail pages are skipped (see FetchOptions.known). */
  known?: Map<string, string>;
}

/** The "/job/..." part of a Workday link, which the search results and saved links share. */
export const workdayJobPath = (url: string) => (url.includes("/job/") ? url.slice(url.indexOf("/job/")) : "");
const MAX_SCAN = 300; // search results to scan per site (sorted by relevance)

function job(fields: Omit<NormalizedJob, "responsibilities" | "requirements" | "preferred" | "salaryMin" | "salaryMax" | "currency" | "payPeriod" | "remoteType">, workplace?: string | null): NormalizedJob {
  const salary = parseSalary(fields.description);
  return {
    ...fields,
    ...extractSections(fields.description),
    salaryMin: salary.min,
    salaryMax: salary.max,
    currency: salary.currency,
    payPeriod: salary.period,
    remoteType: detectRemote(fields.location ?? null, fields.description, workplace ?? null),
  };
}

async function blockedByRobots(url: string, site: string): Promise<FeedOutcome | null> {
  return (await robotsAllows(url)) ? null : { kind: "feed_error", message: `${site} disallows automated access to its job search (robots.txt), so it is checked manually.` };
}

function httpProblem(res: Response, site: string, expectJson = true): FeedOutcome | null {
  if (res.ok && expectJson && !/json/i.test(res.headers.get("content-type") ?? ""))
    return { kind: "feed_error", message: `${site} returned a web page instead of job data. It may be limiting automated access right now; check its careers page manually.` };
  if (res.status === 404) return { kind: "invalid_board", message: `${site} job search not found (HTTP 404). Check the board ID.` };
  if (res.status === 429) return { kind: "rate_limited", message: `${site} rate-limited the request (HTTP 429). Try again later.` };
  if (!res.ok) return { kind: "feed_error", message: `${site} returned HTTP ${res.status}.` };
  return null;
}

/* ---------- Workday: board "tenant/wdN/site", e.g. "adobe/wd5/external_experienced" ---------- */

export function parseWorkdayBoard(board: string) {
  const [tenant, wd, site] = board.split("/");
  if (!tenant || !/^wd\d+$/.test(wd ?? "") || !site) return null;
  const origin = `https://${tenant}.${wd}.myworkdayjobs.com`;
  return { tenant, wd, site, origin, api: `${origin}/wday/cxs/${tenant}/${site}` };
}

export function normalizeWorkdayJob(info: any, companyName: string, board: string): NormalizedJob {
  const html = String(info.jobDescription ?? "");
  const locs = [info.location, ...(info.additionalLocations ?? [])].filter(Boolean);
  return job({
    companyName,
    title: String(info.title ?? "").trim(),
    description: htmlToText(html),
    descriptionHtml: html,
    location: locs.join("; ") || null,
    sourceUrl: info.externalUrl ?? null,
    applyUrl: info.externalUrl ?? null,
    atsProvider: "workday",
    providerJobId: `${board.split("/")[0]}:${info.jobReqId ?? info.id}`,
    rawSource: { id: info.id, jobReqId: info.jobReqId, startDate: info.startDate, timeType: info.timeType },
  }, info.remoteType ?? null);
}

export async function fetchWorkday(board: string, companyName: string, opts: SiteSearch = {}): Promise<FeedOutcome> {
  const keep = opts.keep ?? isDesignRelated;
  const b = parseWorkdayBoard(board);
  if (!b) return { kind: "invalid_board", message: `Workday board "${board}" should look like tenant/wd5/site_name.` };
  const blocked = await blockedByRobots(`${b.api}/jobs`, "Workday");
  if (blocked) return blocked;
  try {
    const hits: { title: string; externalPath: string }[] = [];
    let total = 0;
    for (let offset = 0; offset < MAX_SCAN; offset += 20) {
      const res = await politeFetch(`${b.api}/jobs`, 600, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: opts.search ?? SEARCH }),
      });
      const bad = httpProblem(res, "Workday");
      if (bad) return bad;
      const data = await res.json();
      if (!Array.isArray(data.jobPostings)) return { kind: "feed_error", message: "Workday returned an unexpected payload." };
      if (offset === 0) total = Number(data.total ?? 0);
      hits.push(...data.jobPostings);
      if (data.jobPostings.length < 20 || offset + 20 >= total) break;
    }
    const jobs: NormalizedJob[] = [];
    for (const h of hits.filter((x) => keep(x.title ?? ""))) {
      const path = workdayJobPath(h.externalPath ?? "");
      const saved = path ? opts.known?.get(path) : undefined;
      if (saved) {
        jobs.push({ ...normalizeWorkdayJob({ title: h.title, externalUrl: `${b.origin}/${b.site}${path}` }, companyName, board), providerJobId: saved, partial: true });
        continue;
      }
      const r = await politeFetch(`${b.api}${h.externalPath}`, 600);
      // A rate limit part-way through must not look like a complete feed: missing jobs would be marked closed.
      if (r.status === 429) return { kind: "rate_limited", message: "Workday rate-limited the request (HTTP 429). Try again later." };
      if (!r.ok) continue;
      const d = await r.json();
      if (d?.jobPostingInfo) jobs.push(normalizeWorkdayJob(d.jobPostingInfo, companyName, board));
    }
    return { kind: "ok", jobs, total };
  } catch (e) {
    return { kind: "feed_error", message: `Workday request failed: ${(e as Error).message}` };
  }
}

/* ---------- Eightfold: board "host/domain", e.g. "explore.jobs.netflix.net/netflix.com" ---------- */

export function normalizeEightfoldJob(p: any, companyName: string, host: string): NormalizedJob {
  const html = String(p.job_description ?? "");
  const url = p.canonicalPositionUrl ?? `https://${host}/careers/job/${p.id}`;
  const workplace = /remote/i.test(p.work_location_option ?? "") ? "Remote" : /hybrid/i.test(p.work_location_option ?? "") ? "Hybrid" : null;
  return job({
    companyName,
    title: String(p.name ?? p.posting_name ?? "").trim(),
    description: htmlToText(html),
    descriptionHtml: html,
    location: (p.locations ?? [p.location]).filter(Boolean).join("; ") || null,
    sourceUrl: url,
    applyUrl: url,
    atsProvider: "eightfold",
    providerJobId: `${host}:${p.id}`,
    rawSource: { id: p.id, department: p.department, work_location_option: p.work_location_option, t_create: p.t_create },
  }, workplace);
}

export async function fetchEightfold(board: string, companyName: string, opts: SiteSearch = {}): Promise<FeedOutcome> {
  const keep = opts.keep ?? isDesignRelated;
  const [host, domain] = board.split("/");
  if (!host || !domain) return { kind: "invalid_board", message: `Eightfold board "${board}" should look like careers.example.com/example.com.` };
  const search = (start: number) => `https://${host}/api/apply/v2/jobs?domain=${encodeURIComponent(domain)}&query=${encodeURIComponent(opts.search ?? SEARCH)}&start=${start}&num=10&sort_by=relevance`;
  const blocked = await blockedByRobots(search(0), "Eightfold");
  if (blocked) return blocked;
  try {
    const all: any[] = [];
    let total = 0;
    for (let start = 0; start < MAX_SCAN; start += 10) {
      const res = await politeFetch(search(start), 700);
      const bad = httpProblem(res, companyName);
      if (bad) return bad;
      const data = await res.json().catch(() => null);
      if (!data || !Array.isArray(data.positions)) return { kind: "feed_error", message: `${companyName} job search returned an unexpected response (try again later).` };
      if (start === 0) total = Number(data.count ?? 0);
      all.push(...data.positions);
      if (data.positions.length < 10 || start + 10 >= total) break;
    }
    const jobs = all.filter((p) => keep(p.name ?? "")).map((p) => normalizeEightfoldJob(p, companyName, host));
    return { kind: "ok", jobs, total };
  } catch (e) {
    return { kind: "feed_error", message: `${companyName} request failed: ${(e as Error).message}` };
  }
}

/* ---------- Apple: board "us" (jobs.apple.com search, United States) ---------- */

/** Apple's search and job pages embed their data as JSON; read it instead of scraping markup. */
export function appleHydration(html: string): any | null {
  const m = html.match(/window\.__staticRouterHydrationData\s*=\s*JSON\.parse\(("(?:[^"\\]|\\.)*")\);/);
  if (!m) return null;
  try {
    return JSON.parse(JSON.parse(m[1]));
  } catch {
    return null;
  }
}

export function normalizeAppleJob(d: any, companyName = "Apple"): NormalizedJob {
  const parts: string[] = [];
  const add = (label: string, v: unknown) => { if (typeof v === "string" && v.trim()) parts.push(`${label}\n${v.trim()}`); };
  add("Summary", d.jobSummary);
  add("Description", d.description);
  add("Responsibilities", d.responsibilities);
  add("Minimum Qualifications", d.minimumQualifications);
  add("Preferred Qualifications", d.preferredQualifications);
  for (const f of d.postingFooters ?? []) if (typeof f?.content === "string") parts.push(htmlToText(f.content));
  const text = parts.join("\n\n");
  const locs = (d.locations ?? []).map((l: any) => [l.name, l.stateProvince, l.countryName].filter(Boolean).join(", "));
  const slug = d.transformedPostingTitle ?? "";
  const url = `https://jobs.apple.com/en-us/details/${d.reqId ?? d.id}/${slug}`;
  return job({
    companyName,
    title: String(d.postingTitle ?? "").trim(),
    description: text,
    descriptionHtml: null,
    location: locs.join("; ") || null,
    sourceUrl: url,
    applyUrl: url,
    atsProvider: "apple",
    providerJobId: String(d.positionId ?? d.reqId ?? d.id),
    rawSource: { reqId: d.reqId, postDateInGMT: d.postDateInGMT, teamNames: d.teamNames, homeOffice: d.homeOffice },
  }, d.homeOffice === true ? "Remote" : d.homeOffice === false ? "On-site" : null); // Apple's own remote-eligible flag
}

export async function fetchApple(_board: string, companyName = "Apple", opts: SiteSearch = {}): Promise<FeedOutcome> {
  const keep = opts.keep ?? isDesignRelated;
  const search = (page: number) => `https://jobs.apple.com/en-us/search?search=${encodeURIComponent(opts.search ?? SEARCH)}&sort=relevance&location=united-states-USA&page=${page}`;
  const blocked = await blockedByRobots(search(1), "Apple");
  if (blocked) return blocked;
  try {
    const hits: any[] = [];
    let total = 0;
    for (let page = 1; page <= 8; page++) {
      const res = await politeFetch(search(page), 900, { headers: { Accept: "text/html" } });
      const bad = httpProblem(res, "Apple", false);
      if (bad) return bad;
      const data = appleHydration(await res.text());
      const s = data?.loaderData?.search;
      if (!s || !Array.isArray(s.searchResults)) return { kind: "feed_error", message: "Apple's job search page changed format; check it manually." };
      if (page === 1) total = Number(s.totalRecords ?? 0);
      hits.push(...s.searchResults);
      if (s.searchResults.length < 20) break;
    }
    const jobs: NormalizedJob[] = [];
    for (const h of hits.filter((x) => keep(x.postingTitle ?? ""))) {
      if (opts.known?.has(String(h.positionId ?? h.reqId ?? h.id))) {
        jobs.push({ ...normalizeAppleJob(h, companyName), partial: true });
        continue;
      }
      const r = await politeFetch(`https://jobs.apple.com/en-us/details/${h.reqId ?? h.id}/${h.transformedPostingTitle ?? ""}`, 600, { headers: { Accept: "text/html" } });
      const d = r.ok ? appleHydration(await r.text())?.loaderData?.jobDetails?.jobsData : null;
      jobs.push(normalizeAppleJob(d ?? h, companyName));
    }
    return { kind: "ok", jobs, total };
  } catch (e) {
    return { kind: "feed_error", message: `Apple request failed: ${(e as Error).message}` };
  }
}

/** Plain text of an HTML fragment (exported for tests). */
export const textOf = (html: string) => parse(html).textContent.trim();
