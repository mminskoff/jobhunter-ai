import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/* Chrome's pretend camera and microphone, so recording really runs. */
test.use({ launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] } });
const SHOTS = process.env.PRACTICE_SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const db = new PrismaClient({ datasources: { db: { url: "file:./e2e.db" } } });
let id = "";
test.beforeAll(async ({ request }) => {
  await request.get("/api/health");
  id = (await (await request.post("/api/jobs", { data: { title: "Senior Product Designer", companyName: "Clover Practice Co", location: "Remote - US", description: "Lead our design system in Figma with engineers. Accessibility and enterprise SaaS experience. ".repeat(4) } })).json()).id;
});
test.afterAll(async () => { await db.job.deleteMany({ where: { companyName: "Clover Practice Co" } }); await db.$disconnect(); });

test("practice on camera: record, play back, check, and nothing is uploaded", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") posts.push(r.url()); });
  await page.goto(`/jobs/${id}`);
  await page.getByRole("link", { name: "Practice interview" }).click();
  await expect(page.getByRole("heading", { name: "Practice interview" })).toBeVisible();
  await shot(page, "1-setup");
  await page.getByRole("button", { name: "Start practice" }).click();
  const camera = page.getByTestId("practice-camera");
  await expect(camera).toBeVisible();
  await expect.poll(() => camera.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await expect(page.getByTestId("bounce-open")).toBeHidden();
  await page.getByRole("button", { name: "Record my answer" }).click();
  await expect(page.getByText(/Recording 0:0[1-9]/)).toBeVisible();
  await expect(page.getByTestId("bounce-character")).toHaveAttribute("data-mood", "listening");
  const heights = await Promise.all([page.getByTestId("bounce-tile"), camera].map(async (l) => (await l.boundingBox())!.height));
  expect(Math.abs(heights[0] - heights[1])).toBeLessThan(2);
  await shot(page, "2-recording");
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  const take = page.getByTestId("practice-take");
  await expect(take).toBeVisible();
  await expect.poll(() => take.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await page.getByLabel("Your answer in words").fill("I led the redesign and I cut the steps from 9 to 4. ".repeat(9));
  await page.getByRole("button", { name: "Quick check" }).click();
  await expect(page.getByTestId("practice-results")).toContainText("You gave a number.");
  await shot(page, "3-check");

  // Next while still recording: the old video must not follow to the new question.
  await page.getByRole("button", { name: "Record again" }).click();
  await expect(page.getByText(/Recording 0:0[1-9]/)).toBeVisible();
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(page.getByText("Question 2 of 6")).toBeVisible();
  await expect(camera).toBeVisible();
  await page.waitForTimeout(500);
  await expect(take).toBeHidden();

  await page.evaluate(() => { (window as unknown as { cam: MediaStream }).cam = document.querySelector("video")!.srcObject as MediaStream; });
  await page.getByRole("button", { name: "Finish now" }).click();
  await expect(page.getByText("You practiced 1 answer")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { cam: MediaStream }).cam.getTracks().every((t) => t.readyState === "ended"))).toBe(true);
  expect(posts).toEqual([]);
});

test("no camera: a clear message, and typing works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("", "NotAllowedError")); });
  await page.goto(`/jobs/${id}/practice`);
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByText(/didn't let us use the camera/)).toBeVisible();
  await page.getByText("By typing", { exact: true }).click();
  await page.getByRole("button", { name: "Start practice" }).click();
  await page.getByLabel("Your answer in words").fill("We shipped it.");
  await page.getByRole("button", { name: "Quick check" }).click();
  await expect(page.getByTestId("practice-results")).toContainText("no number");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await shot(page, "4-phone");
});

test("find a coach, choose a time, and nothing is booked", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const posts: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET") posts.push(r.url()); });
  await page.goto("/");
  await page.getByRole("link", { name: "Coaches", exact: true }).click();
  await expect(page.getByTestId("example-note")).toBeVisible();
  await expect(page.getByTestId("coach-card")).toHaveCount(6);
  await shot(page, "5-coaches");
  await page.getByRole("button", { name: "Show my matches" }).click();
  await expect(page.getByTestId("coach-matches").getByTestId("coach-card").first()).toContainText("Helps with interviews");
  await page.goto("/coaches");
  await page.getByLabel("Language").selectOption("Spanish");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("status")).toContainText("1 coach");
  await page.getByRole("link", { name: "Pick a time with Luis Example" }).click();
  await expect(page.getByTestId("example-note")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Pick a time to go on.")).toBeVisible();
  await page.getByText("12:00 PM", { exact: true }).click();
  await shot(page, "6-coach");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Look it over" })).toBeFocused();
  for (const box of await page.getByRole("checkbox").all()) await expect(box).not.toBeChecked();
  await shot(page, "7-review");
  await page.getByRole("button", { name: "Finish the preview" }).click();
  await expect(page.getByText(/nothing was booked, shared or charged/)).toBeVisible();
  expect(posts).toEqual([]);
});

test("coach pages fit on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/coaches?choose=1&need=pay&style=direct", "/coaches/nora"]) {
    await page.goto(path);
    await expect(page.getByTestId("example-note")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await shot(page, "8-coach-phone");
});
