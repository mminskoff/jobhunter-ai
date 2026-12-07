/* Runs once when the server starts. Schedules the daily feed refresh while the app is running. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // Off for tests and when you turn it off with JOBHUNTER_AUTO_REFRESH=0.
  if (process.env.NEXT_DIST_DIR === ".next-e2e" || process.env.JOBHUNTER_AUTO_REFRESH === "0") return;
  const { startDailyRefreshTimer } = await import("./lib/scout/daily");
  startDailyRefreshTimer();
}
