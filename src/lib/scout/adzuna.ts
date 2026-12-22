/* Adzuna: a job-search service with a free official API (developer.adzuna.com). It covers local jobs that
   never reach company job boards (shops, dealerships, clinics). Needs ADZUNA_APP_ID and ADZUNA_APP_KEY in .env.
   Free keys are rate-limited, so searches are paced and capped per refresh. */
import { prisma } from "../db";
import { getSettings, type AppSettings } from "../settings";
import { classifyRole } from "../roles";
import { upsertJob } from "../jobs/store";
import type { NormalizedJob, RemoteType } from "../types";
import { politeFetch } from "./connectors";
import { searchTerms } from "../profiles/track";

/* eslint-disable @typescript-eslint/no-explicit-any */

export const adzunaConfigured = () => Boolean(process.env.ADZUNA_APP_ID?.trim() && process.env.ADZUNA_APP_KEY?.trim());

const PAGES_PER_ROLE = 2;
const PER_PAGE = 50;
const GAP_MS = 2500; // stays under the free tier's per-minute limit
const STATE_KEY = "adzuna";

export interface AdzunaState {
  at: string;
  ok: boolean;
  message: string;
  found?: number;
  created?: number;
}

const strip = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();

export function adzunaSearchUrl(role: string, s: Pick<AppSettings, "track">, page = 1): string {
  const p = new URLSearchParams({
    app_id: process.env.ADZUNA_APP_ID?.trim() ?? "",
    app_key: process.env.ADZUNA_APP_KEY?.trim() ?? "",
    results_per_page: String(PER_PAGE),
    what: role,
    max_days_old: "30",
    "content-type": "application/json",
  });
  if (s.track.near.trim()) {
    p.set("where", s.track.near.trim());
    p.set("distance", String(Math.round(Math.max(1, s.track.radiusMiles) * 1.609)));
  }
  const sched = s.track.schedule;
  if (sched.length === 1 && sched[0] === "full_time") p.set("full_time", "1");
  if (sched.length === 1 && sched[0] === "part_time") p.set("part_time", "1");
  if (sched.length === 1 && sched[0] === "contract") p.set("contract", "1");
  return `https://api.adzuna.com/v1/api/jobs/us/search/${page}?${p.toString()}`;
}

export function normalizeAdzunaJob(a: any): NormalizedJob {
  const description = strip(String(a.description ?? ""));
  const title = strip(String(a.title ?? ""));
  const loc = strip(String(a.location?.display_name ?? "")) || null;
  const remote: RemoteType = /\bremote\b/i.test(`${title} ${description}`) ? "remote" : "unknown";
  // Adzuna estimates pay when a posting has none; only use pay the employer listed.
  const listedPay = String(a.salary_is_predicted ?? "0") !== "1" && (a.salary_min || a.salary_max);
  return {
    companyName: strip(String(a.company?.display_name ?? "")) || "Unknown employer",
    title,
    description,
    descriptionHtml: null,
    responsibilities: [],
    requirements: [],
    preferred: [],
    salaryMin: listedPay ? Math.round(Number(a.salary_min ?? a.salary_max)) : null,
    salaryMax: listedPay ? Math.round(Number(a.salary_max ?? a.salary_min)) : null,
    currency: listedPay ? "USD" : null,
    payPeriod: listedPay ? "year" : null,
    location: loc,
    remoteType: remote,
    sourceUrl: a.redirect_url ?? null,
    applyUrl: a.redirect_url ?? null,
    atsProvider: "adzuna",
    providerJobId: String(a.id),
    rawSource: { id: a.id, created: a.created, category: a.category?.label, contract_time: a.contract_time, contract_type: a.contract_type },
  };
}

async function saveState(v: AdzunaState) {
  await prisma.setting.upsert({ where: { key: STATE_KEY }, create: { key: STATE_KEY, value: JSON.stringify(v) }, update: { value: JSON.stringify(v) } });
}

export async function adzunaState(): Promise<AdzunaState | null> {
  const row = await prisma.setting.findUnique({ where: { key: STATE_KEY } });
  return row ? (JSON.parse(row.value) as AdzunaState) : null;
}

/** Search Adzuna for each of this profile's roles near their area and store matching jobs. */
export async function refreshAdzuna(): Promise<AdzunaState> {
  const s = await getSettings();
  if (!adzunaConfigured()) {
    const st = { at: new Date().toISOString(), ok: false, message: "Adzuna isn't connected: add ADZUNA_APP_ID and ADZUNA_APP_KEY to .env." };
    await saveState(st);
    return st;
  }
  const roles = searchTerms(s);
  if (!roles.length) {
    const st = { at: new Date().toISOString(), ok: false, message: "Pick at least one role to search for." };
    await saveState(st);
    return st;
  }
  let found = 0;
  let created = 0;
  const seen = new Set<string>();
  for (const role of roles) {
    for (let page = 1; page <= PAGES_PER_ROLE; page++) {
      let data: any;
      try {
        const res = await politeFetch(adzunaSearchUrl(role, s, page), GAP_MS);
        if (res.status === 401 || res.status === 403) {
          const st = { at: new Date().toISOString(), ok: false, message: "Adzuna refused the key (check ADZUNA_APP_ID and ADZUNA_APP_KEY)." };
          await saveState(st);
          return st;
        }
        if (res.status === 429) {
          const st = { at: new Date().toISOString(), ok: false, message: `Adzuna's free limit was reached after ${found} jobs. Try again later.`, found, created };
          await saveState(st);
          return st;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        data = await res.json();
      } catch (e) {
        const st = { at: new Date().toISOString(), ok: false, message: `Adzuna request failed: ${(e as Error).message}`, found, created };
        await saveState(st);
        return st;
      }
      const results: any[] = Array.isArray(data?.results) ? data.results : [];
      for (const a of results) {
        const j = normalizeAdzunaJob(a);
        if (!j.providerJobId || seen.has(j.providerJobId) || !classifyRole(j.title, s.roles)) continue;
        seen.add(j.providerJobId);
        found++;
        if ((await upsertJob(j, null)).created) created++;
      }
      if (results.length < PER_PAGE) break;
    }
  }
  // Adzuna only lists jobs from the last 30 days; older ones we haven't seen again are treated as closed.
  await prisma.job.updateMany({
    where: { atsProvider: "adzuna", listingStatus: "open", lastVerifiedAt: { lt: new Date(Date.now() - 30 * 24 * 3600 * 1000) } },
    data: { listingStatus: "closed" },
  });
  const st = { at: new Date().toISOString(), ok: true, message: `Adzuna: ${found} matching jobs near ${s.track.near || "you"} (${created} new).`, found, created };
  await saveState(st);
  return st;
}
