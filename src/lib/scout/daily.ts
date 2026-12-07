/* Daily automatic refresh: checks hourly while the app runs; refreshes all feeds when the last run is a day old.
   Turn it off in Settings (Daily refresh) or with JOBHUNTER_AUTO_REFRESH=0. */
import { getSettings } from "../settings";
import { bulkState, dailyRefreshDue, startBulkRefresh } from "./bulk";

const g = globalThis as unknown as { __jobhunterDailyTimer?: ReturnType<typeof setInterval> };

async function tick() {
  try {
    const s = await getSettings();
    if (!s.autoRefresh) return;
    if (dailyRefreshDue(await bulkState())) {
      console.info("[refresh] starting daily refresh of company feeds");
      await startBulkRefresh({ trigger: "daily" });
    }
  } catch (e) {
    console.warn("[refresh] daily check failed:", (e as Error).message);
  }
}

export function startDailyRefreshTimer() {
  if (g.__jobhunterDailyTimer) return;
  // First check a minute after start (so the app is responsive first), then hourly.
  setTimeout(tick, 60_000);
  g.__jobhunterDailyTimer = setInterval(tick, 60 * 60 * 1000);
}
