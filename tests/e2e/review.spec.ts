import { PrismaClient } from "@prisma/client";
import { expect, test } from "@playwright/test";

const SHOTS = process.env.REVIEW_SHOTS;
const db = new PrismaClient({ datasources: { db: { url: "file:./e2e.db" } } });
const NAMES = ["Harbor Lane", "Juniper Works", "Old Mill Studio"];

test.beforeAll(async ({ request }) => {
  await request.get("/api/health");
  const text = "Lead our design system in Figma with engineers. Accessibility and enterprise SaaS experience. ".repeat(4);
  const add = async (companyName: string, days: number, status?: string) => {
    const { id } = await (await request.post("/api/jobs", { data: { title: "Senior Product Designer", companyName, location: "Remote - US", description: text } })).json() as { id: string };
    await request.post(`/api/applications/${id}`, { data: { status: "Applied" } });
    const at = new Date(Date.now() - days * 86_400_000);
    await db.application.update({ where: { jobId: id }, data: { appliedAt: at } });
    await db.statusHistory.updateMany({ where: { application: { jobId: id } }, data: { at } });
    if (status) await request.post(`/api/applications/${id}`, { data: { status } });
  };
  await add(NAMES[0], 2);
  await add(NAMES[1], 12, "Interviewing");
  await add(NAMES[2], 40);
});
test.afterAll(async () => {
  await db.job.deleteMany({ where: { companyName: { in: NAMES } } });
  await db.$disconnect();
});

test("the Friday review shows the week and lets a silent one go, with undo", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1100 });
  await page.goto("/");
  await expect(page.getByTestId("week-card")).toContainText("Someone wants to talk to you");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/week-card.png` });
  await page.getByRole("link", { name: "Friday review" }).click();
  await expect(page.getByRole("heading", { name: "Friday review" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Heard back" })).toContainText("Juniper Works");
  await expect(page.getByRole("region", { name: "Sent" })).toContainText("Harbor Lane");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/review.png`, fullPage: true });

  const row = page.getByTestId("let-go").filter({ hasText: "Old Mill Studio" });
  const status = async () => (await db.application.findFirstOrThrow({ where: { job: { companyName: NAMES[2] } } }));
  const applied = (await status()).appliedAt;
  await row.getByRole("button", { name: /Let it go/ }).click();
  await expect(row).toContainText("One less thing to carry");
  expect((await status()).status).toBe("Withdrawn");
  await row.getByRole("button", { name: /Undo/ }).click();
  await expect(row.getByRole("button", { name: /Let it go/ })).toBeVisible();
  expect(await status()).toMatchObject({ status: "Applied", appliedAt: applied });
});

test("the Friday review fits on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/review");
  await expect(page.getByTestId("week-line")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/review-phone.png`, fullPage: true });
});
