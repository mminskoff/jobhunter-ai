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
  await page.getByText("One question at a time", { exact: true }).click();
  await page.getByRole("button", { name: "Start practice" }).click();
  const camera = page.getByTestId("practice-camera");
  await expect(camera).toBeVisible();
  await expect.poll(() => camera.evaluate((v: HTMLVideoElement) => v.videoWidth)).toBeGreaterThan(0);
  await expect(page.getByTestId("bounce-open")).toBeHidden();
  // It fills the screen, fits without scrolling, and the menu behind can't be reached.
  expect(await page.getByTestId("practice-call").boundingBox()).toMatchObject({ x: 0, y: 0, width: 1440 });
  expect(await page.getByTestId("practice-call").evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(0);
  await expect(page.locator("nav").first()).toHaveAttribute("inert", "");
  const track = (kind: "Audio" | "Video") => camera.evaluate((v: HTMLVideoElement, k) => (v.srcObject as MediaStream)[k === "Audio" ? "getAudioTracks" : "getVideoTracks"]()[0].enabled, kind);
  await page.getByRole("button", { name: "Mute", exact: true }).click();
  await expect(page.getByText("You're muted")).toBeVisible();
  expect(await track("Audio")).toBe(false);
  await page.getByRole("button", { name: "Unmute" }).click();
  expect(await track("Audio")).toBe(true);
  await page.getByRole("button", { name: "Stop camera" }).click();
  await expect(page.getByText("Your camera is off")).toBeVisible();
  expect(await track("Video")).toBe(false);
  await page.getByRole("button", { name: "Start camera" }).click();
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
  await page.getByRole("button", { name: "End practice" }).click();
  await expect(page.getByText("You practiced 1 answer")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { cam: MediaStream }).cam.getTracks().every((t) => t.readyState === "ended"))).toBe(true);
  await expect(page.locator("nav").first()).not.toHaveAttribute("inert", "");
  expect(posts).toEqual([]);
});

test("the call fits small laptops and phones", async ({ page }) => {
  for (const [width, height] of [[1280, 720], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.goto(`/jobs/${id}/practice`);
    await page.getByText("One question at a time", { exact: true }).click();
    await page.getByRole("button", { name: "Start practice" }).click();
    await expect(page.getByTestId("practice-camera")).toBeVisible();
    await expect(page.getByRole("button", { name: "Record my answer" })).toBeInViewport();
    const question = (await page.getByTestId("practice-question").boundingBox())!;
    const bar = (await page.getByRole("group", { name: "Call controls" }).boundingBox())!;
    expect(question.y + question.height).toBeLessThan(bar.y); // the controls never cover the question
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await shot(page, `call-${width}`);
  }
});

test("no camera: a clear message, and typing works on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("", "NotAllowedError")); });
  await page.goto(`/jobs/${id}/practice`);
  await page.getByText("One question at a time", { exact: true }).click();
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByText(/camera and microphone are blocked for this site/)).toBeVisible();
  await page.getByText("By typing", { exact: true }).click();
  const pick = page.getByLabel("What would you like to practice?");
  await pick.selectOption({ label: "Tell me about a time you pushed back because you thought your boss was making the wrong call." });
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByText("Question 1 of 1")).toBeVisible();
  await expect(page.getByTestId("practice-question")).toContainText("pushed back");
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
  await expect(page.getByTestId("coach-photo")).toHaveCount(6);
  await shot(page, "5-coaches");
  await page.getByRole("link", { name: "Interviews", exact: true }).click();
  await expect(page.getByRole("link", { name: "Interviews", exact: true })).toHaveAttribute("aria-current", "true");
  await expect(page.getByTestId("coach-card").first()).toContainText("Knows your field");
  await page.goto("/coaches");
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Language").selectOption("Spanish");
  await page.getByRole("button", { name: "Show coaches" }).click();
  await expect(page.getByRole("status")).toContainText("1 coach");
  await page.getByRole("link", { name: "Luis Example" }).click();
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
  for (const path of ["/coaches?help=pay&style=direct", "/coaches/nora"]) {
    await page.goto(path);
    await expect(page.getByTestId("example-note")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  }
  await shot(page, "8-coach-phone");
  await page.goto("/coaches");
  await shot(page, "9-coaches-phone");
});
