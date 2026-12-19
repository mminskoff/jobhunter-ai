/* Daily automatic refresh: checks hourly while the app runs; refreshes all feeds when the last run is a day old.
   Turn it off in Settings (Daily refresh) or with JOBHUNTER_AUTO_REFRESH=0. */
import { getSettings } from "../settings";
import { bulkState, dailyRefreshDue, startBulkRefresh } from "./bulk";
import { allProfileIds, profileContext } from "../profiles/registry";

const g = globalThis as unknown as { __jobhunterDailyTimer?: ReturnType<typeof setInterval> };

/** Checks every profile, one at a time; each runs its own sources. */
async function tick() {
  for (const id of allProfileIds()) {
    await profileContext.run(id, async () => {
      try {
        const s = await getSettings();
        if (!s.autoRefresh) return;
        if (dailyRefreshDue(await bulkState())) {
          console.info(`[refresh] starting daily refresh for profile ${id}`);
          await startBulkRefresh({ trigger: "daily" });
          // Let one profile's refresh finish before the next starts (polite to the sources).
          for (let i = 0; i < 180 && (await bulkState())?.running; i++) await new Promise((r) => setTimeout(r, 10_000));
        }
      } catch (e) {
        console.warn(`[refresh] daily check failed for ${id}:`, (e as Error).message);
      }
    });
  }
}

export function startDailyRefreshTimer() {
  if (g.__jobhunterDailyTimer) return;
  // First check a minute after start (so the app is responsive first), then hourly.
  setTimeout(tick, 60_000);
  g.__jobhunterDailyTimer = setInterval(tick, 60 * 60 * 1000);
}
