import { defineConfig, devices } from "@playwright/test";

/* The hosted copy with logins on: its own empty database and profiles, and a stand-in for Supabase. */
export default defineConfig({
  testDir: "tests/logins",
  timeout: 120_000,
  expect: { timeout: 20_000 },
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3110", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    { command: "node tests/logins/fake-supabase.mjs", url: "http://localhost:3111/_links", reuseExistingServer: false },
    {
      command: "rm -rf prisma/logins-e2e.db prisma/logins-e2e.db-journal storage/profiles/logins-e2e storage/profiles/logins-e2e.json storage/profiles/logins-e2e-limits.json storage/profiles/logins-e2e-sessions.json && npx prisma db push --skip-generate && npx next " + (process.env.LOGINS_BUILT === "1" ? "start" : "dev") + " -p 3110", // LOGINS_BUILT=1 tests a finished build in .next-logins, which is steadier
      url: "http://localhost:3110/api/health",
      timeout: 180_000,
      reuseExistingServer: false,
      stderr: "pipe",
      env: { DATABASE_URL: "file:./logins-e2e.db", NEXT_DIST_DIR: ".next-logins", JOBHUNTER_HOSTED: "1", JOBHUNTER_PASSWORD: "", ANTHROPIC_API_KEY: "", JOBHUNTER_BOUNCE: "1", ADZUNA_APP_ID: "", ADZUNA_APP_KEY: "", SUPABASE_URL: "http://localhost:3111", SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test" },
    },
  ],
});
