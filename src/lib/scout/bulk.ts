/* Refresh many company feeds in the background, one at a time (polite to each site).
   Used by the "Refresh feeds" button and by the daily automatic refresh. */
import { prisma } from "../db";
import { refreshCompany } from "./refresh";
import { getSettings } from "../settings";
import { adzunaConfigured, refreshAdzuna } from "./adzuna";
import { currentProfileId, profileContext } from "../profiles/registry";

const KEY = "bulkRefresh";
export const FEED_PROVIDERS = ["greenhouse", "lever", "ashby", "workday", "eightfold", "apple"];

export interface BulkState {
  running: boolean;
  startedAt: number;
  finishedAt?: number;
  total: number;
  done: number;
  current: string;
  errors: number;
  newJobs: number;
  trigger?: "manual" | "daily";
}

async function setState(v: BulkState) {
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(v) }, update: { value: JSON.stringify(v) } });
}

export async function bulkState(): Promise<BulkState | null> {
  const cur = await prisma.setting.findUnique({ where: { key: KEY } });
  return cur ? (JSON.parse(cur.value) as BulkState) : null;
}

/** Starts a refresh unless one is already running (a run older than 45 minutes is treated as stuck). */
export async function startBulkRefresh(opts: { tierMax?: number; trigger?: "manual" | "daily" } = {}): Promise<BulkState> {
  const cur = await bulkState();
  if (cur?.running && Date.now() - cur.startedAt < 45 * 60 * 1000) return cur;
  const companies = await prisma.company.findMany({
    where: { atsProvider: { in: FEED_PROVIDERS }, atsBoardId: { not: null }, ...(opts.tierMax ? { tier: { lte: opts.tierMax } } : {}) },
    orderBy: [{ tier: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const s = await getSettings();
  const useAdzuna = s.track.kind === "general" && adzunaConfigured();
  const useBoards = s.track.kind !== "general" || s.track.companyBoards;
  if (!useBoards) companies.length = 0;
  const state: BulkState = { running: true, startedAt: Date.now(), total: companies.length + (useAdzuna ? 1 : 0), done: 0, current: "", errors: 0, newJobs: 0, trigger: opts.trigger ?? "manual" };
  await setState(state);
  // The refresh keeps running after the request ends, so pin it to this profile.
  const profileId = await currentProfileId();
  void profileContext.run(profileId, async () => {
    if (useAdzuna) {
      state.current = "Adzuna job search";
      await setState(state);
      try {
        const r = await refreshAdzuna();
        if (!r.ok) state.errors++;
        state.newJobs += r.created ?? 0;
      } catch {
        state.errors++;
      }
      state.done++;
      await setState(state);
    }
    for (const c of companies) {
      state.current = c.name;
      try {
        const r = await refreshCompany(c.id);
        if (!["verified", "verified_no_matches"].includes(r.status)) state.errors++;
        state.newJobs += r.created ?? 0;
      } catch {
        state.errors++;
      }
      state.done++;
      await setState(state);
    }
    state.running = false;
    state.current = "";
    state.finishedAt = Date.now();
    await setState(state);
    console.info(`[refresh] ${state.trigger} refresh finished: ${state.done} feeds, ${state.newJobs} new jobs, ${state.errors} errors`);
  });
  return state;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** True when the last finished refresh (of any kind) is older than ~a day. */
export function dailyRefreshDue(last: BulkState | null, now = Date.now()): boolean {
  if (!last) return true;
  if (last.running && now - last.startedAt < 45 * 60 * 1000) return false;
  const ref = last.finishedAt ?? last.startedAt;
  return now - ref >= DAY_MS - 30 * 60 * 1000;
}
