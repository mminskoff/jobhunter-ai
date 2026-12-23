/* Refresh many company feeds in the background, one at a time (polite to each site).
   Used by the "Refresh feeds" button and by the daily automatic refresh. */
import { forgetClient, prisma } from "../db";
import { refreshCompany } from "./refresh";
import { getSettings } from "../settings";
import { adzunaConfigured, refreshAdzuna } from "./adzuna";
import { currentProfileId, profileContext } from "../profiles/registry";
import { FEED_PROVIDERS, prepareSearch } from "../profiles/boards";

const KEY = "bulkRefresh";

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

/** Companies refreshed at the same time. */
const PARALLEL = 4;

async function setState(v: BulkState) {
  await prisma.setting.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(v) }, update: { value: JSON.stringify(v) } });
}

/* Profiles with a refresh running in this server process. A saved "running" state that isn't here
   was cut off by a restart, so it shows as finished instead of blocking the button for 45 minutes. */
const g = globalThis as unknown as { __bulkRunning?: Set<string>; __bulkAgain?: Set<string>; __bulkStopped?: Set<string> };
const runningHere = (g.__bulkRunning ??= new Set<string>());
/** Profiles that changed what they're looking for during a search, so it has to run once more. */
const runAgain = (g.__bulkAgain ??= new Set<string>());

/** Profiles deleted during a search, so it ends early. */
const stopped = (g.__bulkStopped ??= new Set<string>());

/** Ends a deleted profile's search. A site already being read finishes first, and its jobs have nowhere to go. */
export function stopSearch(id: string) {
  runAgain.delete(id);
  if (runningHere.has(id)) stopped.add(id);
}

export async function bulkState(): Promise<BulkState | null> {
  const cur = await prisma.setting.findUnique({ where: { key: KEY } });
  if (!cur) return null;
  const s = JSON.parse(cur.value) as BulkState;
  if (s.running && !runningHere.has(await currentProfileId())) return { ...s, running: false, current: "", finishedAt: s.finishedAt ?? s.startedAt };
  return s;
}

/** Search with the new choices: now, or as soon as the search that's already running ends. */
export async function searchWithNewChoices(): Promise<void> {
  const id = await currentProfileId();
  if (runningHere.has(id)) runAgain.add(id);
  else await startBulkRefresh({ trigger: "manual" });
}

/** Starts a refresh unless one is already running (a run older than 45 minutes is treated as stuck). */
export async function startBulkRefresh(opts: { tierMax?: number; trigger?: "manual" | "daily" } = {}): Promise<BulkState> {
  const cur = await bulkState();
  if (cur?.running) return cur;
  // Claim the run right away, so a double click can't start two.
  const profileId = await currentProfileId();
  if (runningHere.has(profileId)) return { running: true, startedAt: Date.now(), total: 0, done: 0, current: "", errors: 0, newJobs: 0 };
  runningHere.add(profileId);
  try {
    return await launch(profileId, opts);
  } catch (e) {
    runningHere.delete(profileId);
    throw e;
  }
}

async function launch(profileId: string, opts: { tierMax?: number; trigger?: "manual" | "daily" }): Promise<BulkState> {
  await prepareSearch();
  const companies = await prisma.company.findMany({
    where: { atsProvider: { in: FEED_PROVIDERS }, atsBoardId: { not: null }, ...(opts.tierMax ? { tier: { lte: opts.tierMax } } : {}) },
    orderBy: [{ tier: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });
  const s = await getSettings();
  const useAdzuna = s.track.kind === "general" && adzunaConfigured();
  const state: BulkState = { running: true, startedAt: Date.now(), total: companies.length + (useAdzuna ? 1 : 0), done: 0, current: "", errors: 0, newJobs: 0, trigger: opts.trigger ?? "manual" };
  await setState(state);
  // The refresh keeps running after the request ends, so pin it to this profile.
  void profileContext.run(profileId, async () => {
    try {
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
      // A few companies at a time. Each site still gets its own spacing between requests (politeFetch),
      // so this only overlaps different sites, like a slow careers site with quick job boards.
      const queue = [...companies];
      const inFlight = new Set<string>();
      const worker = async () => {
        for (let c = queue.shift(); c && !stopped.has(profileId); c = queue.shift()) {
          inFlight.add(c.name);
          state.current = [...inFlight].join(", ");
          try {
            const r = await refreshCompany(c.id);
            if (!["verified", "verified_no_matches"].includes(r.status)) state.errors++;
            state.newJobs += r.created ?? 0;
          } catch {
            state.errors++;
          }
          inFlight.delete(c.name);
          state.done++;
          state.current = [...inFlight].join(", ");
          await setState(state);
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, companies.length) }, worker));
      state.running = false;
      state.current = "";
      state.finishedAt = Date.now();
      await setState(state);
      console.info(`[refresh] ${state.trigger} refresh finished: ${state.done} feeds, ${state.newJobs} new jobs, ${state.errors} errors`);
    } catch (e) {
      if (!stopped.has(profileId)) console.error("[refresh]", (e as Error).message);
    } finally {
      runningHere.delete(profileId);
      if (stopped.delete(profileId)) await forgetClient(profileId);
      else if (runAgain.delete(profileId)) await startBulkRefresh({ trigger: "manual" }).catch((e) => console.error("[refresh]", (e as Error).message));
    }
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
