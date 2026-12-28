import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.LEARN_SHOTS;
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); };
const db = new PrismaClient({ datasources: { db: { url: "file:./e2e.db" } } });
const JOBS = [["Willow Learn Co", "CSS, A/B testing and SQL."], ["Aspen Learn Co", "CSS and A/B testing."], ["Cedar Learn Co", "CSS."]];
const fact = (id: string, text: string) => ({ id, text, sourceRef: "resume.pdf · p1", status: "verified" });
const resume = {
  contact: { name: "Elena Marsh", headline: "Product Designer", website: "", email: "", phone: "" }, summary: fact("sum", "Designs calm tools."),
  employers: [], earlierLabel: "", earlier: [], skills: [{ id: "sk", label: "Tools", fact: fact("tools", "Figma, design systems, accessibility, AI") }], recognition: [], education: [], additions: [], extractionWarnings: [],
};
let old: { data: string } | null = null;
const lines = async () => (await db.profile.findUniqueOrThrow({ where: { id: "master" } })).data;
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test.beforeAll(async ({ request }) => {
  await request.get("/api/health");
  old = await db.profile.findUnique({ where: { id: "master" }, select: { data: true } });
  const data = JSON.stringify(resume);
  await db.profile.upsert({ where: { id: "master" }, create: { id: "master", data, sourceFile: "resume.pdf", sourceHash: "x" }, update: { data } });
  for (const [companyName, asks] of JOBS) {
    const { id } = await (await request.post("/api/jobs", { data: { title: "Senior Product Designer", companyName, location: "Remote - US", description: `Help people do good work. You know ${asks} `.repeat(4) } })).json();
    await db.job.update({ where: { id }, data: { matchScore: 95 } });
  }
});
test.afterAll(async () => {
  await db.setting.deleteMany({ where: { key: "learn" } });
  await db.job.deleteMany({ where: { companyName: { in: JOBS.map(([c]) => c) } } });
  if (old) await db.profile.update({ where: { id: "master" }, data: old });
  else await db.profile.deleteMany({ where: { id: "master" } });
  await db.$disconnect();
});

test("pick a skill, practice it, say you know it, and the resume stays the same", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const before = await lines();
  await page.goto("/");
  await page.getByRole("link", { name: "Learn", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Learn", exact: true })).toBeVisible();

  // Which jobs ask for it.
  const css = page.getByTestId("skill-css");
  const count = css.getByRole("button", { name: /strong matches ask for this/ });
  await count.click();
  await expect(css.getByRole("link", { name: /Willow Learn Co/ })).toBeVisible();
  await count.click();
  await expect(css.getByRole("link", { name: /Willow Learn Co/ })).toBeHidden();

  // Learn it, undo, learn it again.
  await css.getByRole("button", { name: "I want to learn it: CSS" }).click();
  await expect(css.getByRole("status")).toHaveText("CSS is on your learning list.");
  await css.getByRole("button", { name: "Undo: CSS" }).click();
  await css.getByRole("button", { name: "I want to learn it: CSS" }).click();
  await expect(css.getByRole("status")).toBeVisible();
  await page.getByTestId("skill-ab-testing").getByRole("button", { name: "I want to learn it: A/B testing" }).click();
  await expect(page.getByTestId("skill-ab-testing").getByRole("status")).toBeVisible();
  await page.reload();
  const card = page.getByTestId("learning-card");
  await expect(card.getByRole("heading", { name: "CSS" })).toBeVisible();
  await expect(card.getByRole("link", { name: /Open lesson/ })).toHaveAttribute("href", "https://web.dev/learn/css/welcome");
  await expect(page.getByRole("region", { name: "Next on your list" })).toContainText("A/B testing");
  await shot(page, "learn-1440");

  // Practice it, by typing.
  await card.getByRole("link", { name: "Practice" }).click();
  await expect(page.getByRole("heading", { name: "Practice CSS" })).toBeVisible();
  await expect(page.getByText("Mock interview")).toHaveCount(0);
  await page.getByText("By typing", { exact: true }).click();
  await shot(page, "practice-1440");
  await page.getByRole("button", { name: "Start practice" }).click();
  await expect(page.getByText("Question 1 of 3")).toBeVisible();
  await page.getByLabel("Your answer in words").fill("I changed the spacing on our help page.");
  await page.getByRole("button", { name: "Quick check" }).click();
  await expect(page.getByTestId("practice-results")).toBeVisible();

  // Know it. Nothing is added to the resume until they write the line.
  await page.goto("/learn");
  await card.getByRole("button", { name: "I know this" }).click();
  await expect(card.getByRole("status")).toHaveText("You know CSS. It’s not on your resume yet.");
  expect(await lines()).toBe(before);
  await shot(page, "known-1440");
  // The dev server reloads when the test database changes, which can swallow a click. A finished build does this the first time.
  await expect(async () => {
    const add = card.getByRole("link", { name: "Add a line about CSS" });
    if (await add.isVisible()) await add.click();
    await expect(page.getByLabel("Add a line")).toBeFocused({ timeout: 4000 });
  }).toPass({ timeout: 20_000 });
  expect(await lines()).toBe(before);
  await page.goBack();
  await expect(page.getByRole("region", { name: "Skills you know" })).toContainText("CSS");
});

test("learn pages fit on phones", async ({ page, request }) => {
  await request.post("/api/learn", { data: { skill: "css", state: "learning" } });
  await request.post("/api/learn", { data: { skill: "sql", state: "known" } });
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/learn", "/learn/guides/tell-a-good-story", "/learn/practice/css"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      expect(await wide(page)).toBeLessThanOrEqual(width);
      await shot(page, `${path.split("/").slice(1).join("-")}-${width}`);
    }
  }
  await page.goto("/learn");
  for (const b of await page.locator("main").getByRole("button").all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole("link", { name: /Tell a good story/ }).click();
  await expect(page.getByRole("link", { name: "Pick a job" })).toBeVisible();
});
