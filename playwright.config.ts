import { defineConfig, devices } from "@playwright/test";

// The e2e server uses its own SQLite file (prisma/e2e.db, recreated each run) and build dir,
// so tests never touch your real data and can run while `npm run dev` is up on :3000.
const env = { DATABASE_URL: "file:./e2e.db", NEXT_DIST_DIR: ".next-e2e", ANTHROPIC_API_KEY: "", JOBHUNTER_BOUNCE: "1" };

// E2E_PORT lets two copies of the code run their tests at the same time.
const port = process.env.E2E_PORT ?? "3100";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "rm -f prisma/e2e.db prisma/e2e.db-journal && npx prisma db push --skip-generate && npx tsx scripts/setup.ts && npx next " + (process.env.E2E_BUILT === "1" ? "start" : "dev") + ` -p ${port}`, // E2E_BUILT=1 tests a finished build in .next-e2e, like the live app. The dev server can reload mid-click.
    url: `http://localhost:${port}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: "pipe",
    stderr: "pipe",
    env,
  },
});
