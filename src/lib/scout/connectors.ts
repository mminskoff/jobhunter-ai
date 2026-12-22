/* Job Scout — public ATS job-board connectors (Greenhouse, Lever, Ashby). */
import { publicFetch } from "../public-fetch";
import type { AtsProvider, FeedOutcome, NormalizedJob } from "../types";
import { isDesignRelated } from "../roles";
import { normalizeAshbyJob, normalizeGreenhouseJob, normalizeLeverJob } from "./normalize";
import { fetchApple, fetchEightfold, fetchWorkday } from "./careers";
import { CAREER_SITE_PROVIDERS } from "../types";

const UA = "JobHunterAI-local/0.1 (personal job search tool)";

/** Simple per-host politeness limiter: at most one request every `gapMs` per host. */
const lastHit = new Map<string, number>();
export async function politeFetch(url: string, gapMs = 350, init: RequestInit = {}): Promise<Response> {
  const host = new URL(url).host;
  const now = Date.now();
  const wait = Math.max(0, (lastHit.get(host) ?? 0) + gapMs - now);
  lastHit.set(host, now + wait);
  if (wait) await new Promise((r) => setTimeout(r, wait));
  return publicFetch(url, { ...init, headers: { "User-Agent": UA, Accept: "application/json", ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(20000) });
}

function classify(res: Response, provider: string, board: string): FeedOutcome | null {
  if (res.status === 404) return { kind: "invalid_board", message: `${provider} board "${board}" not found (HTTP 404).` };
  if (res.status === 429) return { kind: "rate_limited", message: `${provider} rate-limited the request (HTTP 429). Try again later.` };
  if (res.status === 401 || res.status === 403)
    return { kind: "feed_error", message: `${provider} refused access (HTTP ${res.status}). The board may be private.` };
  if (!res.ok) return { kind: "feed_error", message: `${provider} returned HTTP ${res.status}.` };
  return null;
}

export interface FetchOptions {
  /** Only keep design-related postings (default true). Totals still count all postings. */
  designOnly?: boolean;
  /** Which titles to keep instead of design roles (used by non-design profiles). */
  keep?: (title: string) => boolean;
  /** Search terms for career sites that need a search (Workday, Eightfold, Apple). One search per term. */
  searches?: string[];
  /** Jobs already saved with details: provider job id (or a Workday "/job/..." path) → saved provider job id. Their detail pages are skipped. */
  known?: Map<string, string>;
}

function keeper(opts: FetchOptions): (title: string) => boolean {
  if (opts.designOnly === false) return () => true;
  return opts.keep ?? isDesignRelated;
}

export async function fetchGreenhouse(board: string, companyName: string, opts: FetchOptions = {}): Promise<FeedOutcome> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs?content=true`;
  try {
    const res = await politeFetch(url);
    const bad = classify(res, "Greenhouse", board);
    if (bad) return bad;
    const data = await res.json();
    const all = (data.jobs ?? []) as { title: string; id: number }[];
    const keep = all.filter((j) => keeper(opts)(j.title));
    const jobs: NormalizedJob[] = [];
    for (const j of keep) {
      // Already saved: the list has what we need to confirm it's open, so skip the extra request.
      if (opts.known?.has(String(j.id))) {
        jobs.push({ ...normalizeGreenhouseJob(j, companyName, undefined), partial: true });
        continue;
      }
      // Pay ranges are only exposed on the single-job endpoint.
      let pay: unknown[] | undefined;
      try {
        const r = await politeFetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${j.id}?pay_transparency=true`, 250);
        if (r.ok) pay = (await r.json()).pay_input_ranges;
      } catch {
        /* pay is optional */
      }
      jobs.push(normalizeGreenhouseJob(j, companyName, pay));
    }
    return { kind: "ok", jobs, total: all.length };
  } catch (e) {
    return { kind: "feed_error", message: `Greenhouse request failed: ${(e as Error).message}` };
  }
}

export async function fetchLever(site: string, companyName: string, opts: FetchOptions = {}): Promise<FeedOutcome> {
  const all: unknown[] = [];
  const limit = 100;
  try {
    for (let skip = 0; skip < 5000; skip += limit) {
      const res = await politeFetch(`https://api.lever.co/v0/postings/${encodeURIComponent(site)}?mode=json&skip=${skip}&limit=${limit}`);
      const bad = classify(res, "Lever", site);
      if (bad) return bad;
      const page = (await res.json()) as unknown[];
      if (!Array.isArray(page)) return { kind: "feed_error", message: "Lever returned an unexpected payload." };
      all.push(...page);
      if (page.length < limit) break;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const keep = (all as any[]).filter((j) => keeper(opts)(j.text ?? ""));
    return { kind: "ok", jobs: keep.map((j) => normalizeLeverJob(j, companyName)), total: all.length };
  } catch (e) {
    return { kind: "feed_error", message: `Lever request failed: ${(e as Error).message}` };
  }
}

export async function fetchAshby(board: string, companyName: string, opts: FetchOptions = {}): Promise<FeedOutcome> {
  try {
    const res = await politeFetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}?includeCompensation=true`);
    const bad = classify(res, "Ashby", board);
    if (bad) return bad;
    const data = await res.json();
    if (!Array.isArray(data.jobs)) return { kind: "feed_error", message: "Ashby returned an unexpected payload." };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const listed = (data.jobs as any[]).filter((j) => j.isListed !== false);
    const keep = listed.filter((j) => keeper(opts)(j.title ?? ""));
    return { kind: "ok", jobs: keep.map((j) => normalizeAshbyJob(j, companyName)), total: listed.length };
  } catch (e) {
    return { kind: "feed_error", message: `Ashby request failed: ${(e as Error).message}` };
  }
}

export async function fetchBoard(provider: string, board: string, companyName: string, opts: FetchOptions = {}): Promise<FeedOutcome> {
  // Career sites search by keyword: run one search per term and merge the results.
  if ((CAREER_SITE_PROVIDERS as readonly string[]).includes(provider) && opts.searches && opts.searches.length) {
    const byId = new Map<string, NormalizedJob>();
    let total = 0;
    for (const search of opts.searches) {
      const out = await fetchCareerSite(provider, board, companyName, { search, keep: opts.keep, known: opts.known });
      if (out.kind !== "ok") return out;
      total = Math.max(total, out.total);
      for (const j of out.jobs) byId.set(j.providerJobId ?? j.sourceUrl ?? j.title, j);
    }
    return { kind: "ok", jobs: [...byId.values()], total };
  }
  if ((CAREER_SITE_PROVIDERS as readonly string[]).includes(provider)) return fetchCareerSite(provider, board, companyName, { keep: opts.keep, known: opts.known });
  switch (provider as AtsProvider) {
    case "greenhouse":
      return fetchGreenhouse(board, companyName, opts);
    case "lever":
      return fetchLever(board, companyName, opts);
    case "ashby":
      return fetchAshby(board, companyName, opts);
    default:
      return { kind: "unsupported", message: `"${provider}" is not supported yet (Greenhouse, Lever, Ashby, Workday, Eightfold and Apple are).` };
  }
}

function fetchCareerSite(provider: string, board: string, companyName: string, o: { search?: string; keep?: (t: string) => boolean; known?: Map<string, string> }): Promise<FeedOutcome> {
  if (provider === "workday") return fetchWorkday(board, companyName, o);
  if (provider === "eightfold") return fetchEightfold(board, companyName, o);
  return fetchApple(board, companyName, o);
}

/* ---------- Single-job fetch (used by manual URL entry) ---------- */

export function parseAtsUrl(url: string): { provider: AtsProvider; board: string; jobId: string } | null {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    if (/greenhouse\.io$/.test(u.hostname)) {
      const jobId = u.searchParams.get("gh_jid") ?? parts[parts.indexOf("jobs") + 1];
      const board = u.searchParams.get("for") ?? parts[0];
      if (board && jobId && /^\d+$/.test(jobId)) return { provider: "greenhouse", board, jobId };
    }
    if (u.hostname === "jobs.lever.co" && parts.length >= 2) return { provider: "lever", board: parts[0], jobId: parts[1] };
    if (u.hostname === "jobs.ashbyhq.com" && parts.length >= 2) return { provider: "ashby", board: parts[0], jobId: parts[1] };
    const ghJid = u.searchParams.get("gh_jid");
    if (ghJid) return null; // company-hosted Greenhouse embed — board unknown
  } catch {
    /* invalid */
  }
  return null;
}

export async function fetchSingleAtsJob(url: string, companyName?: string): Promise<NormalizedJob | null> {
  const p = parseAtsUrl(url);
  if (!p) return null;
  const name = companyName || p.board;
  if (p.provider === "greenhouse") {
    const res = await politeFetch(`https://boards-api.greenhouse.io/v1/boards/${p.board}/jobs/${p.jobId}?pay_transparency=true`);
    if (!res.ok) throw new Error(`Greenhouse returned HTTP ${res.status} for that job.`);
    const j = await res.json();
    return normalizeGreenhouseJob(j, companyName || j.company_name || name, j.pay_input_ranges);
  }
  if (p.provider === "lever") {
    const res = await politeFetch(`https://api.lever.co/v0/postings/${p.board}/${p.jobId}?mode=json`);
    if (!res.ok) throw new Error(`Lever returned HTTP ${res.status} for that job.`);
    return normalizeLeverJob(await res.json(), name);
  }
  const out = await fetchAshby(p.board, name, { designOnly: false });
  if (out.kind !== "ok") throw new Error(out.message);
  const j = out.jobs.find((x) => x.providerJobId === p.jobId);
  if (!j) throw new Error("That Ashby posting is no longer listed on the public board.");
  return j;
}
