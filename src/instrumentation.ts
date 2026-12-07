/* Runs once when the server starts. Schedules the daily feed refresh while the app is running.
   Off for tests and when JOBHUNTER_AUTO_REFRESH=0. The NEXT_RUNTIME check must wrap the import so the
   edge bundle never includes server-only code. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_DIST_DIR === ".next-e2e" || process.env.JOBHUNTER_AUTO_REFRESH === "0") return;
    const { startDailyRefreshTimer } = await import("./lib/scout/daily");
    startDailyRefreshTimer();
  }
}
