import { PrismaClient } from "@prisma/client";
import { expect, test, type Page } from "@playwright/test";

/* AI is off in this copy, so these cover the free buttons, the canvas, and what a typed question says without AI. */
const SHOTS = process.env.BOUNCE_SHOTS;
const db = new PrismaClient({ datasources: { db: { url: "file:./e2e.db" } } });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

test.beforeAll(async ({ request }) => {
  await request.get("/api/health");
  const text = "Lead our design system in Figma with engineers. Accessibility, prototyping and enterprise SaaS experience. 8+ years of experience. ".repeat(4);
  const add = async (title: string, companyName: string) => (await (await request.post("/api/jobs", { data: { title, companyName, location: "Remote - US", description: text } })).json()).id as string;
  await add("Staff Product Designer, Design Systems", "Lantern Goods");
  await add("Senior Product Designer", "Maple Street Works");
  const quiet = await add("Senior Product Designer, Platform", "Fern and Field");
  expect((await request.post(`/api/applications/${quiet}`, { data: { status: "Applied" } })).ok()).toBe(true);
  const long = new Date(Date.now() - 12 * 86_400_000);
  await db.application.update({ where: { jobId: quiet }, data: { appliedAt: long } });
  await db.statusHistory.updateMany({ where: { application: { jobId: quiet } }, data: { at: long } });
});
test.afterAll(async () => {
  await db.job.deleteMany({ where: { companyName: { in: ["Lantern Goods", "Maple Street Works", "Fern and Field"] } } });
  await db.$disconnect();
});

test("chat and canvas show side by side, cards open, and the page comes back", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/jobs");
  // The first page after startup is still compiling, so an early click can be lost.
  await expect(async () => {
    await page.getByTestId("bounce-open").click({ timeout: 2000 });
    await expect(page.getByLabel("Ask Bounce")).toBeFocused({ timeout: 2000 });
  }).toPass();
  await shot(page, "1-chat");
  await page.getByRole("button", { name: "Show my best matches" }).click();

  const canvas = page.getByTestId("bounce-canvas");
  await expect(canvas.getByRole("heading", { name: "Best matches" })).toBeVisible();
  const chatBox = (await page.getByLabel("Chat with Bounce").boundingBox())!;
  const canvasBox = (await canvas.boundingBox())!;
  expect(chatBox.x + chatBox.width).toBeLessThanOrEqual(canvasBox.x + 1);
  await expect(page.locator("main")).toHaveAttribute("inert", "");
  await expect(canvas.getByRole("button", { name: /Fern and Field/ })).toBeHidden(); // already applied
  await shot(page, "2-matches");

  await canvas.getByRole("button", { name: /Lantern Goods/ }).click();
  await expect(canvas.getByText("On your resume", { exact: true })).toBeVisible();
  await shot(page, "3-job");
  await canvas.getByRole("button", { name: "Best matches" }).click();
  await expect(canvas.getByRole("button", { name: /Maple Street Works/ })).toBeVisible();
  await canvas.getByRole("button", { name: /Lantern Goods/ }).click();

  // Opening the real page puts the canvas away and keeps the chat.
  await canvas.getByRole("link", { name: "Open the full job" }).click();
  await expect(page).toHaveURL(/\/jobs\/\w+/);
  await expect(canvas).toBeHidden();
  await expect(page.getByLabel("Chat with Bounce")).toBeVisible();
  await expect(page.locator("main")).not.toHaveAttribute("inert", "");
  await page.getByLabel("Ask Bounce").press("Escape");
  await expect(page.getByTestId("bounce-open")).toBeFocused();
});

test("today's plan has working buttons, and following up takes it off the list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("bounce-open").click();
  await page.getByRole("button", { name: "What should I do today?" }).click();
  const canvas = page.getByTestId("bounce-canvas");
  const item = canvas.getByRole("listitem").filter({ hasText: "Follow up with Fern and Field" });
  await expect(item).toBeVisible();
  await shot(page, "4-today");

  // "Help me write it" asks in the chat. With AI off it says so, and the free buttons are offered.
  await item.getByRole("button", { name: "Help me write it" }).click();
  await expect(page.getByText(/Typed questions need AI/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await item.getByRole("button", { name: "I followed up" }).click();
  await expect(item).toBeHidden();

  await page.getByRole("button", { name: "Where do my applications stand?" }).click();
  await canvas.getByRole("button", { name: /Fern and Field/ }).click();
  await expect(canvas.getByText("Stage: Applied")).toBeVisible();
});

test("on a phone the chat and canvas take turns", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByTestId("bounce-open").click();
  await page.getByRole("button", { name: "What should I do today?" }).click();
  const card = page.getByRole("button", { name: /Your plan for today/ });
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.getByTestId("bounce-canvas")).toBeVisible();
  expect(await page.evaluate(() => [...document.querySelectorAll("*")].filter((e) => e.getBoundingClientRect().right > 391).map((e) => `${e.closest("main") ? "PAGE" : "BOUNCE"} ${e.tagName} ${String(e.className).slice(0, 90)} ${Math.round(e.getBoundingClientRect().right)}`))).toEqual([]);
  await shot(page, "5-phone");
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(card).toBeVisible();
});

test("canvas buttons save, undo, and ask before making a resume", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByTestId("bounce-open").click();
  await page.getByRole("button", { name: "Show my best matches" }).click();
  const canvas = page.getByTestId("bounce-canvas");
  await canvas.getByRole("button", { name: /Maple Street Works/ }).click();
  await canvas.getByRole("button", { name: "Save job" }).click();
  const chat = page.getByLabel("Chat with Bounce");
  await expect(chat.getByText("Saved Maple Street Works.")).toBeVisible();
  await expect(canvas.getByText("Stage: Interested")).toBeVisible();
  await chat.getByRole("button", { name: "Undo" }).click();
  await expect(chat.getByText("Maple Street Works isn't saved anymore.")).toBeVisible();
  await expect(canvas.getByRole("button", { name: "Save job" })).toBeVisible();

  const drafts = await db.resumeVersion.count();
  await canvas.getByRole("button", { name: "Tailor my resume" }).click();
  const card = page.getByTestId("bounce-suggestion");
  await expect(card.getByText(/Free. Basic mode/)).toBeVisible();
  await shot(page, "6-card");
  await card.getByRole("button", { name: "No thanks" }).click();
  await expect(chat.getByText(/I left it as it was/)).toBeVisible();
  expect(await db.resumeVersion.count()).toBe(drafts);
  await canvas.getByRole("button", { name: "Tailor my resume" }).click();
  await card.getByRole("button", { name: "Yes, make a draft" }).click();
  await chat.getByRole("link", { name: "Review it" }).click();
  await expect(page).toHaveURL(/\/studio\/\w+/);
  expect(await db.resumeVersion.count()).toBe(drafts + 1);
});

test("typed suggestions wait for a yes, and a note shows up on the open job page", async ({ page }) => {
  const job = await db.job.findFirstOrThrow({ where: { companyName: "Fern and Field" }, include: { application: true } });
  // AI is off here, so stand in for its answer. The buttons use the real app.
  await page.route("**/api/bounce", async (route) => {
    const body = route.request().postDataJSON() as { question?: string };
    if (!body.question) return route.continue();
    const ask = async (suggest: object) => (await page.request.post("/api/bounce", { data: { suggest } })).json();
    await route.fulfill({ json: { text: "I'm sorry. That's hard to hear. There's no rush.", next: [], suggestions: [await ask({ do: "note", jobId: job.id, text: "They filled the role" }), await ask({ do: "stage", jobId: job.id, stage: "Rejected" })] } });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/jobs/${job.id}`);
  await page.getByTestId("bounce-open").click();
  await page.getByLabel("Ask Bounce").fill("Fern and Field turned me down");
  await page.getByLabel("Ask Bounce").press("Enter");
  const cards = page.getByTestId("bounce-suggestion");
  await expect(cards).toHaveCount(2);
  await shot(page, "7-rejection");
  expect((await db.application.findUniqueOrThrow({ where: { jobId: job.id } })).status).toBe("Applied");

  await page.getByRole("button", { name: "Yes, add it" }).click();
  await expect(page.locator("#notes")).toHaveValue(/They filled the role/);
  await page.getByRole("button", { name: "Yes, move it" }).click();
  await expect(page.getByText("Moved Fern and Field to Rejected.")).toBeVisible();
  await expect(page.getByTestId("status-select")).toHaveValue("Rejected");
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(page.getByTestId("status-select")).toHaveValue("Applied");
});

test("a job posted in two cities shows once in Bounce and counts once on Companies", async ({ page, request }) => {
  const name = "Juniper Repeat Co";
  const company = await db.company.create({ data: { name } });
  try {
    const description = "Lead our design system in Figma with engineers. Accessibility, prototyping and enterprise SaaS experience. ".repeat(4);
    for (const location of ["Remote - US", "Remote - US, Eastern"])
      expect((await request.post("/api/jobs", { data: { title: "Senior Product Designer", companyName: name, location, description } })).ok()).toBe(true);
    await db.job.updateMany({ where: { companyName: name }, data: { companyId: company.id, matchScore: 99, matchRank: 99 } });

    for (const [size, width] of [["computer", 1440], ["phone", 390]] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/companies?q=${encodeURIComponent(name)}`);
      const count = page.getByTestId("company-row").getByRole("link", { name: "1", exact: true });
      await expect(count).toBeVisible();
      await shot(page, `companies-${size}`);
      await count.click();
      await expect(page.getByTestId("showing")).toHaveText("1 job");
      await expect(async () => {
        await page.getByTestId("bounce-open").click({ timeout: 2000 });
        await expect(page.getByLabel("Ask Bounce")).toBeVisible({ timeout: 2000 });
      }).toPass();
      await page.getByRole("button", { name: "Show my best matches" }).click();
      if (size === "phone") await page.getByRole("button", { name: /^Best matches/ }).click(); // the chat and canvas take turns
      const cards = page.getByTestId("bounce-canvas").getByRole("button", { name: new RegExp(name) });
      await expect(cards).toHaveCount(1);
      await expect(cards).toContainText("Also in Remote - US");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await shot(page, `repeats-${size}`);
    }
  } finally {
    await db.job.deleteMany({ where: { companyName: name } });
    await db.company.delete({ where: { id: company.id } });
  }
});
