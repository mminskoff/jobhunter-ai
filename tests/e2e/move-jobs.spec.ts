import fs from "node:fs";
import { expect, test } from "@playwright/test";

test("Settings makes a file of tracked jobs, and only the live site takes one", async ({ page }) => {
  await page.goto("/settings");
  const box = page.getByRole("region", { name: "Copy your jobs to the live site" });
  await box.scrollIntoViewIfNeeded();
  await box.screenshot({ path: "test-results/jobs-file.png" });
  const download = page.waitForEvent("download");
  await box.getByRole("link", { name: "Make a jobs file" }).click();
  const d = await download;
  expect(d.suggestedFilename()).toBe("sprung-back-jobs.json");
  expect(JSON.parse(fs.readFileSync(await d.path(), "utf8"))).toMatchObject({ kind: "sprung-back-jobs", version: 1 });
  expect((await page.request.post("/api/move-jobs", { multipart: { file: { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") } } })).status()).toBe(404);
});
